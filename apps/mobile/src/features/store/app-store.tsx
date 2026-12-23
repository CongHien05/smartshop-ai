import { mergeBuyerOrders } from '@/lib/commerce/order-state';
import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import * as Linking from 'expo-linking';
import type {
  CartItem,
  Category,
  OrderSummary,
  OrderStatus,
  RecommendationResult,
  Address,
  OrderDetail,
  Profile,
  FairFeedControls,
  SellerProduct,
  SellerVideo,
  ProductCard,
  ProductDetail,
  VideoCard,
} from '@/lib/types';
import { MOCK_CATEGORIES, MOCK_PRODUCTS, MOCK_VIDEOS } from '@/lib/mocks/catalog';
import {
  DEFAULT_FAIRFEED,
  computeRecommendations,
  type VideoSignal,
  type RecommendedProductItem,
} from '@/lib/recommendation-engine';
import { clampCartQuantity } from '@/lib/commerce/cart-logic';
import { createVideoFeedPager } from '@/lib/video/feed-pagination';
import {
  describeApiError,
  mobileApi,
  isRealModeConfigured,
  mobileAuth,
  onMobileSessionInvalidated,
} from '@/lib/api/client';
import { MOBILE_AUTH_EMAIL_PATH, type RecoveryDeepLinkPayload } from '@/lib/auth/auth-core';
import { explainRecommendation } from '../../../../shared/recommendation-explanation';
import { signupConfirmationRedirect } from '../../../../shared/signup-confirmation';
import { readAllPages } from '../../../../shared/shopping-tools';

type DisplayRecommendation = RecommendedProductItem | {
  product: ProductDetail;
  reason: string;
  source: 'server';
};

interface ToastState {
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export type MobileAuthStatus = 'loading' | 'authenticated' | 'guest' | 'error';

interface AppStoreValue {
  // Real Supabase Auth + Authoritative /me RBAC
  authStatus: MobileAuthStatus;
  authError: string | null;
  sessionExpired: boolean;
  profile: Profile | null;
  reloadSession: () => Promise<void>;
  signIn: (
    email: string,
    password: string
  ) => Promise<{ ok: true; profile: Profile } | { ok: false; message: string }>;
  signUp: (params: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<
    | { ok: true; requiresEmailConfirmation: boolean; profile: Profile | null }
    | { ok: false; message: string }
  >;
  signOut: () => Promise<{ revocationConfirmed: boolean }>;
  updateProfileName: (
    displayName: string
  ) => Promise<{ ok: true; profile: Profile } | { ok: false; message: string }>;
  requestPasswordRecovery: (
    email: string
  ) => Promise<{ ok: true } | { ok: false; message: string }>;
  establishRecoverySession: (
    payload: RecoveryDeepLinkPayload
  ) => Promise<{ ok: true } | { ok: false; message: string }>;
  completePasswordReset: (
    newPassword: string
  ) => Promise<{ ok: true } | { ok: false; message: string }>;

  // Cart & Addresses & Orders
  cartItems: CartItem[];
  addToCart: (product: ProductCard, qty?: number) => Promise<boolean>;
  updateCartQty: (cartItemId: string, qty: number) => void;
  removeCartItem: (cartItemId: string) => void;
  addresses: Address[];
  addAddress: (addr: Omit<Address, 'id'>) => Promise<boolean>;
  updateAddress: (id: string, patch: Omit<Address, 'id'>) => Promise<boolean>;
  removeAddress: (id: string) => void;
  checkoutOwnerScope: string;
  orders: OrderDetail[];
  rememberBuyerOrder: (order: OrderDetail) => void;
  rememberBuyerSummaries: (page: { items: OrderSummary[] }) => void;
  reloadSeller: () => Promise<void>;
  reloadCommerce: () => Promise<void>;
  reloadCatalog: () => Promise<void>;
  catalogError: string | null;
  catalogCategories: Category[];
  sellerOrders: OrderSummary[];
  cancelOrder: (orderId: string) => Promise<void>;
  // Personalization, FairFeed, Budget, Compare
  consentGranted: boolean;
  setConsentGranted: (val: boolean) => void;
  signals: VideoSignal[];
  recordSignal: (params: {
    videoId: string;
    type: 'watch_progress' | 'watch_complete' | 'skip' | 'like' | 'product_click';
    watchSeconds?: number;
    durationSeconds?: number;
    productId?: string;
  }) => void;
  clearSignals: () => void;
  preferredCategoryIds: string[];
  togglePreferredCategory: (catId: string) => void;
  budgetLimitVnd: number | null;
  setBudgetLimitVnd: (val: number | null) => void;
  mustHaveRequirements: string[];
  toggleMustHaveReq: (id: string) => void;
  fairFeed: FairFeedControls;
  updateFairFeed: (partial: Partial<FairFeedControls>) => void;
  resetFairFeed: () => void;
  recommendations: DisplayRecommendation[];
  savedCompareIds: string[];
  toggleCompareProduct: (productId: string) => { added: boolean; limitReached: boolean };
  setCompareIds: (ids: string[]) => void;
  // Catalog synced with Seller mutations
  catalogProducts: ProductDetail[];
  allCatalogProducts: ProductDetail[];
  catalogVideos: VideoCard[];
  videoFeedLoading: boolean;
  videoFeedError: string | null;
  videoFeedHasMore: boolean;
  loadMoreVideos: () => Promise<void>;
  retryVideoFeed: () => Promise<void>;
  // Seller Portal
  sellerApplicationStatus: 'loading' | 'none' | 'pending' | 'approved' | 'rejected' | 'error';
  refreshSellerApplication: () => Promise<void>;
  sellerApplicationBusy: boolean;
  applyForSeller: () => Promise<void>;
  sellerProducts: SellerProduct[];
  saveSellerProduct: (id: string, patch: Record<string, unknown>) => Promise<SellerProduct>;
  createSellerDraftProduct: (input: Parameters<typeof mobileApi.postSellerProduct>[0]) => Promise<SellerProduct>;
  sellerVideos: SellerVideo[];
  toggleSellerVideoPublic: (id: string) => Promise<void>;
  toggleSellerVideoProduct: (videoId: string, productId: string) => Promise<void>;
  advanceSellerOrderStatus: (orderId: string, currentStatus?: OrderStatus) => Promise<void>;
  // Toast
  toast: ToastState | null;
  showToast: (message: string, type?: ToastState['type']) => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

async function loadSellerProducts() {
  const products = new Map<string, SellerProduct>();
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await mobileApi.getSellerProducts({ limit: 50, cursor });
    if (!page.ok) return page;
    for (const product of page.data.items) products.set(product.id, product);
    cursor = page.data.next_cursor ?? undefined;
    if (!cursor || cursors.has(cursor)) break;
    cursors.add(cursor);
  } while (cursor);
  return { ok: true as const, data: { items: Array.from(products.values()) } };
}

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  // Không bao giờ khởi tạo tài khoản Demo giả lập trên đường chạy thật
  const [authStatus, setAuthStatus] = useState<MobileAuthStatus>('loading');
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<OrderDetail[]>([]);

  // Privacy: behavior tracking opt-in defaults to OFF
  const [consentGranted, setConsentState] = useState(false);
  const [signalsMap, setSignalsMap] = useState<Map<string, VideoSignal>>(new Map());
  const [preferredCategoryIds, setPreferredCategoryIds] = useState<string[]>([]);
  const [budgetLimitVnd, setBudgetLimitVnd] = useState<number | null>(null);
  const [mustHaveRequirements, setMustHaveRequirements] = useState<string[]>([]);
  const [fairFeed, setFairFeed] = useState<FairFeedControls>(DEFAULT_FAIRFEED);
  const configured = isRealModeConfigured();
  const [savedCompareIds, setSavedCompareIds] = useState<string[]>(configured ? [] : ['prod-01', 'prod-09']);

  const [sellerApplicationStatus, setSellerApplicationStatus] = useState<AppStoreValue['sellerApplicationStatus']>('loading');
  const [sellerApplicationBusy, setSellerApplicationBusy] = useState(false);
  const applicationRead = useRef(0);
  const applicationSubmitOwner = useRef<string | null>(null);
  const [sellerProducts, setSellerProducts] = useState<SellerProduct[]>([]);
  const [sellerVideos, setSellerVideos] = useState<SellerVideo[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [catalogCategories, setCatalogCategories] = useState<Category[]>(configured ? [] : MOCK_CATEGORIES);
  const [catalogProducts, setCatalogProducts] = useState<ProductDetail[]>(configured ? [] : MOCK_PRODUCTS);
  const [videoPager] = useState(() => createVideoFeedPager(mobileApi.getVideoFeed, configured ? [] : MOCK_VIDEOS));
  const videoFeed = useSyncExternalStore(videoPager.subscribe, videoPager.getSnapshot, videoPager.getSnapshot);
  const catalogVideos = videoFeed.items;
  const [catalogDataError, setCatalogDataError] = useState<string | null>(null);
  const catalogError = catalogDataError ?? (catalogVideos.length === 0 ? videoFeed.error : null);
  const [sellerOrders, setSellerOrders] = useState<OrderSummary[]>([]);
  const [serverRecommendations, setServerRecommendations] = useState<RecommendationResult>();
  const cartQueue = useRef<Promise<unknown>>(Promise.resolve());

  const activeOwnerId = authStatus === 'authenticated' ? profile?.id ?? null : null;
  const previousOwnerId = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (previousOwnerId.current === activeOwnerId) return;
    previousOwnerId.current = activeOwnerId;
    cartQueue.current = Promise.resolve();
    setServerRecommendations(undefined);
    setSellerOrders([]);
    setCartItems([]);
    setAddresses([]);
    setOrders([]);
    applicationRead.current++;
    applicationSubmitOwner.current = null;
    setSellerApplicationBusy(false);
    setSellerApplicationStatus('loading');
    setSellerProducts([]);
    setSellerVideos([]);
    setConsentState(false);
    setSignalsMap(new Map());
    setPreferredCategoryIds([]);
    setBudgetLimitVnd(null);
    setMustHaveRequirements([]);
    setFairFeed(DEFAULT_FAIRFEED);
    setSavedCompareIds(configured ? [] : ['prod-01', 'prod-09']);
    setToast(null);
  }, [activeOwnerId, configured]);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const reloadSession = useCallback(async () => {
    setAuthStatus((prev) => (prev === 'authenticated' ? prev : 'loading'));
    setAuthError(null);

    const restored = await mobileAuth.restoreSession(mobileApi);
    if (restored.status === 'authenticated') {
      setProfile(restored.profile);
      setSessionExpired(false);
      setAuthError(null);
      setAuthStatus('authenticated');
      return;
    }
    if (restored.status === 'error') {
      setProfile(null);
      setAuthError(restored.message);
      setAuthStatus('error');
      return;
    }

    setProfile(null);
    setSessionExpired(restored.sessionExpired);
    setAuthError(null);
    setAuthStatus('guest');
    if (restored.sessionExpired) {
      showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'warning');
    }
  }, [showToast]);

  // Khôi phục phiên thật từ SecureStore + GET /me khi mở ứng dụng (và dọn phiên demo cũ)
  useEffect(() => {
    let active = true;
    mobileAuth.restoreSession(mobileApi).then((restored) => {
      if (!active) return;
      if (restored.status === 'authenticated') {
        setProfile(restored.profile);
        setSessionExpired(false);
        setAuthError(null);
        setAuthStatus('authenticated');
      } else if (restored.status === 'error') {
        setProfile(null);
        setAuthError(restored.message);
        setAuthStatus('error');
      } else {
        setProfile(null);
        setSessionExpired(restored.sessionExpired);
        setAuthError(null);
        setAuthStatus('guest');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Tự động nhận thông báo khi client HTTP phát hiện 401 refresh thất bại
  useEffect(() => {
    return onMobileSessionInvalidated(() => {
      setProfile(null);
      setSessionExpired(true);
      setAuthError(null);
      setAuthStatus('guest');
      showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'warning');
    });
  }, [showToast]);

  // Khi ứng dụng quay lại foreground, kiểm tra làm mới token nếu đang đăng nhập
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && authStatus === 'authenticated') {
        mobileAuth.getAccessToken().then((token) => {
          if (!token) {
            setProfile(null);
            setSessionExpired(true);
            setAuthStatus('guest');
          } else if (profile?.display_name === null) {
            void reloadSession();
          }
        });
      }
    });
    return () => sub.remove();
  }, [authStatus, profile?.display_name, reloadSession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await mobileAuth.signIn(email, password, mobileApi);
      if (!res.ok) {
        return { ok: false as const, message: res.message };
      }
      setProfile(res.profile);
      setSessionExpired(false);
      setAuthError(null);
      setAuthStatus('authenticated');
      showToast('Đăng nhập thành công', 'success');
      return { ok: true as const, profile: res.profile };
    },
    [showToast]
  );

  const signUp = useCallback(
    async (params: { displayName: string; email: string; password: string }) => {
      const appRedirect = Linking.createURL(MOBILE_AUTH_EMAIL_PATH.confirmation);
      const supabaseOrigin = process.env.EXPO_PUBLIC_SUPABASE_URL;
      const redirectUrl = supabaseOrigin
        ? signupConfirmationRedirect(supabaseOrigin, appRedirect)
        : appRedirect;
      const res = await mobileAuth.signUp(
        {
          displayName: params.displayName,
          email: params.email,
          password: params.password,
          emailRedirectTo: redirectUrl,
        },
        mobileApi
      );
      if (!res.ok) {
        return { ok: false as const, message: res.message };
      }
      if (!res.requiresEmailConfirmation && res.profile) {
        setProfile(res.profile);
        setSessionExpired(false);
        setAuthError(null);
        setAuthStatus('authenticated');
        showToast('Đăng ký và đăng nhập thành công', 'success');
      } else {
        showToast('Đã gửi yêu cầu đăng ký. Vui lòng kiểm tra email xác nhận.', 'info');
      }
      return {
        ok: true as const,
        requiresEmailConfirmation: res.requiresEmailConfirmation,
        profile: res.profile,
      };
    },
    [showToast]
  );

  const signOut = useCallback(async () => {
    // Xóa trạng thái phiên trên giao diện ngay lập tức theo AC-UC01-01
    cartQueue.current = Promise.resolve();
    setServerRecommendations(undefined);
    setSellerOrders([]);
    setProfile(null);
    setSessionExpired(false);
    setAuthError(null);
    setAuthStatus('guest');

    const res = await mobileAuth.signOut();
    if (!res.revocationConfirmed) {
      showToast(
        'Đã kết thúc phiên trên thiết bị (chưa xác nhận thu hồi trên máy chủ).',
        'warning'
      );
      return { revocationConfirmed: false };
    }
    showToast('Đã đăng xuất', 'info');
    return { revocationConfirmed: true };
  }, [showToast]);

  const updateProfileName = useCallback(
    async (displayName: string) => {
      const clean = displayName.trim();
      if (!clean) {
        return { ok: false as const, message: 'Tên hiển thị không được để trống.' };
      }
      const res = await mobileApi.patchMe(clean);
      if (!res.ok) {
        const msg = describeApiError(res.error);
        if (res.status === 401) {
          setProfile(null);
          setSessionExpired(true);
          setAuthStatus('guest');
        }
        return { ok: false as const, message: msg };
      }
      setProfile(res.data);
      setAuthStatus('authenticated');
      showToast('Đã cập nhật tên hiển thị', 'success');
      return { ok: true as const, profile: res.data };
    },
    [showToast]
  );

  const requestPasswordRecovery = useCallback(async (email: string) => {
    const redirectTo = Linking.createURL(MOBILE_AUTH_EMAIL_PATH.recovery);
    const res = await mobileAuth.requestPasswordRecovery(email, redirectTo);
    if (!res.ok) {
      return { ok: false as const, message: res.message };
    }
    return { ok: true as const };
  }, []);

  const establishRecoverySession = useCallback(async (payload: RecoveryDeepLinkPayload) => {
    const res = await mobileAuth.establishRecoverySession(payload);
    if (!res.ok) {
      return { ok: false as const, message: res.message };
    }
    return { ok: true as const };
  }, []);

  const completePasswordReset = useCallback(
    async (newPassword: string) => {
      const res = await mobileAuth.completePasswordReset(newPassword);
      if (!res.ok) {
        return { ok: false as const, message: res.message };
      }
      showToast('Đã đặt lại mật khẩu thành công. Vui lòng đăng nhập.', 'success');
      return { ok: true as const };
    },
    [showToast]
  );

  const reloadCatalog = useCallback(async () => {
    if (!configured) return;
    try {
      const [cats, products] = await Promise.all([
        readAllPages(async cursor => { const r = await mobileApi.getCategories({ limit: 50, cursor }); if (!r.ok) throw Error(r.error.message); return r.data; }),
        readAllPages(async cursor => { const r = await mobileApi.getProducts({ limit: 50, cursor }); if (!r.ok) throw Error(r.error.message); return r.data; }),
        videoPager.refresh(),
      ]);
      setCatalogCategories(cats);
      setCatalogProducts(products.map(product => ({ ...product, description: null, attributes: {}, images: [] })));
      setCatalogDataError(null);
    } catch (e) { setCatalogDataError(e instanceof Error ? e.message : 'Không tải được danh mục.'); }
  }, [configured, videoPager]);

  useEffect(() => {
    const start = setTimeout(() => { void reloadCatalog(); }, 0);
    return () => clearTimeout(start);
  }, [reloadCatalog]);

  const rememberBuyerOrder = useCallback((order: OrderDetail) => {
    if (!activeOwnerId || previousOwnerId.current !== activeOwnerId) return;
    setOrders(previous => mergeBuyerOrders(previous, [order]));
  }, [activeOwnerId]);

  const rememberBuyerSummaries = useCallback((page: { items: OrderSummary[] }) => {
    if (!activeOwnerId || previousOwnerId.current !== activeOwnerId) return;
    setOrders(previous => {
      const summaries = new Map(page.items.map(order => [order.id, order]));
      const changed = previous.flatMap(detail => {
        const summary = summaries.get(detail.id);
        return summary && summary.status !== detail.status ? [{ ...detail, ...summary }] : [];
      });
      return changed.length ? mergeBuyerOrders(previous, changed) : previous;
    });
  }, [activeOwnerId]);

  const reloadCommerce = useCallback(async () => {
    const owner = activeOwnerId;
    if (!owner) return;
    const [cart, addressList, orderList, suggestions] = await Promise.all([
      mobileApi.getCart(), mobileApi.getAddresses(), mobileApi.getOrders(), mobileApi.getRecommendations({ limit: 6 }),
    ]);
    if (previousOwnerId.current !== owner) return;
    if (cart.ok) setCartItems(cart.data.items);
    if (addressList.ok) setAddresses(addressList.data.items);
    if (suggestions.ok) setServerRecommendations(suggestions.data);
    const failure = [cart, addressList, orderList, suggestions].find(result => !result.ok);
    if (failure && !failure.ok) showToast(failure.error.message, 'error');
    if (orderList.ok) {
      const details = await Promise.all(orderList.data.items.map(order => mobileApi.getOrderDetail(order.id)));
      if (previousOwnerId.current === owner) {
        setOrders(previous => mergeBuyerOrders(previous, details.flatMap(result => result.ok ? [result.data] : [])));
        const detailFailure = details.find(result => !result.ok);
        if (detailFailure && !detailFailure.ok) showToast(detailFailure.error.message, 'error');
      }
    }
  }, [activeOwnerId, showToast]);

  useEffect(() => {
    const start = setTimeout(() => { void reloadCommerce(); }, 0);
    return () => clearTimeout(start);
  }, [reloadCommerce]);
  const isSeller = Boolean(profile?.roles.includes('seller'));
  const reloadSeller = useCallback(async () => {
    if (!activeOwnerId || !isSeller) return;
    const [products, videos, incoming] = await Promise.all([loadSellerProducts(), mobileApi.getSellerVideos(), mobileApi.getSellerOrders()]);
    if (previousOwnerId.current !== activeOwnerId) return;
    if (products.ok) setSellerProducts(products.data.items);
    if (videos.ok) setSellerVideos(videos.data.items);
    if (incoming.ok) setSellerOrders(incoming.data.items);
    const failure = [products, videos, incoming].find(result => !result.ok);
    if (failure && !failure.ok) showToast(failure.error.message, 'error');
  }, [activeOwnerId, isSeller, showToast]);
  useEffect(() => {
    const start = setTimeout(() => { void reloadSeller(); }, 0);
    return () => clearTimeout(start);
  }, [reloadSeller]);

  const writeCart = useCallback((productId: string, plan: (items: CartItem[]) => number) => {
    const owner = activeOwnerId;
    if (!owner) {
      showToast('Hãy đăng nhập để cập nhật giỏ hàng.', 'warning');
      return Promise.resolve(false);
    }
    const operation = cartQueue.current.then(async () => {
      if (previousOwnerId.current !== owner) return false;
      const cart = await mobileApi.getCart();
      if (previousOwnerId.current !== owner) return false;
      if (!cart.ok) { showToast(cart.error.message, 'error'); return false; }
      const result = await mobileApi.putCart(productId, clampCartQuantity(plan(cart.data.items)));
      if (previousOwnerId.current !== owner) return false;
      if (!result.ok) { showToast(result.error.message, 'error'); return false; }
      setCartItems(result.data.items);
      return true;
    });
    cartQueue.current = operation.catch(() => false);
    return operation;
  }, [activeOwnerId, showToast]);

  const addToCart = useCallback(async (product: ProductCard, qty = 1) => {
    if (!product.in_stock) { showToast('Sản phẩm tạm hết hàng.', 'warning'); return false; }
    const added = await writeCart(product.id, items => (items.find(i => i.product_id === product.id)?.quantity ?? 0) + qty);
    if (added) showToast('Đã thêm vào giỏ hàng.', 'success');
    return added;
  }, [writeCart, showToast]);
  const updateCartQty = useCallback((id: string, qty: number) => {
    const item = cartItems.find(i => i.id === id);
    if (item) void writeCart(item.product_id, () => qty);
  }, [cartItems, writeCart]);
  const removeCartItem = useCallback((id: string) => updateCartQty(id, 0), [updateCartQty]);

  const addAddress = useCallback(async (addr: Omit<Address, 'id'>) => {
    const result = await mobileApi.postAddress(addr);
    if (previousOwnerId.current !== activeOwnerId) return false;
    if (!result.ok) { showToast(result.error.message, 'error'); return false; }
    setAddresses(prev => [result.data, ...prev]);
    showToast('Đã lưu địa chỉ.', 'success');
    return true;
  }, [activeOwnerId, showToast]);
  const updateAddress = useCallback(async (id: string, patch: Omit<Address, 'id'>) => {
    const result = await mobileApi.patchAddress(id, patch);
    if (previousOwnerId.current !== activeOwnerId) return false;
    if (!result.ok) { showToast(result.error.message, 'error'); return false; }
    setAddresses(prev => prev.map(a => a.id === id ? result.data : a));
    return true;
  }, [activeOwnerId, showToast]);
  const removeAddress = useCallback(() => {
    showToast('API hiện hỗ trợ thêm và sửa địa chỉ.', 'info');
  }, [showToast]);

  const checkoutOwnerScope = ('real:' + (activeOwnerId ?? 'guest'));

  const cancelOrder = useCallback(async (id: string) => {
    const result = await mobileApi.cancelOrder(id);
    if (previousOwnerId.current !== activeOwnerId) return;
    if (!result.ok) { showToast(result.error.message, 'error'); return; }
    const refreshed = await mobileApi.getOrderDetail(id);
    if (refreshed.ok && previousOwnerId.current === activeOwnerId) {
      setOrders(prev => mergeBuyerOrders(prev, [refreshed.data]));
    }
    showToast('Đã hủy đơn hàng.', 'success');
  }, [activeOwnerId, showToast]);

  const setConsentGranted = useCallback(
    (val: boolean) => {
      setConsentState(val);
      if (!val) {
        setSignalsMap(new Map());
      }
      showToast(
        val ? 'Đã bật cá nhân hóa theo video' : 'Đã tắt cá nhân hóa và xóa tín hiệu xem',
        'info'
      );
    },
    [showToast]
  );

  const clearSignals = useCallback(() => {
    setSignalsMap(new Map());
    showToast('Đã xóa toàn bộ tín hiệu xem video trong phiên', 'info');
  }, [showToast]);

  const recordSignal = useCallback(
    (params: {
      videoId: string;
      type: 'watch_progress' | 'watch_complete' | 'skip' | 'like' | 'product_click';
      watchSeconds?: number;
      durationSeconds?: number;
      productId?: string;
    }) => {
      if (!consentGranted) return;
      const vid = catalogVideos.find((v) => v.id === params.videoId);
      const productIds = vid?.product_ids ?? [];
      const categoryIds = Array.from(
        new Set(catalogProducts.filter((p) => productIds.includes(p.id)).map((p) => p.category_id))
      );

      setSignalsMap((prev) => {
        const next = new Map(prev);
        const cur: VideoSignal = next.get(params.videoId) ?? {
          videoId: params.videoId,
          categoryIds,
          productIds,
          watchSeconds: 0,
          durationSeconds: params.durationSeconds ?? 15,
          completed: false,
          skipped: false,
          liked: false,
          productClickedIds: [],
        };
        const updated: VideoSignal = { ...cur, productClickedIds: [...cur.productClickedIds] };
        if (typeof params.watchSeconds === 'number' && params.watchSeconds > updated.watchSeconds) {
          updated.watchSeconds = params.watchSeconds;
        }
        if (typeof params.durationSeconds === 'number' && params.durationSeconds > 0) {
          updated.durationSeconds = params.durationSeconds;
        }
        if (params.type === 'watch_complete') {
          updated.completed = true;
          updated.skipped = false;
        } else if (params.type === 'skip' && !updated.completed && updated.watchSeconds < 3) {
          updated.skipped = true;
        } else if (params.type === 'like') {
          updated.liked = !updated.liked;
        } else if (params.type === 'product_click' && params.productId) {
          if (!updated.productClickedIds.includes(params.productId)) {
            updated.productClickedIds.push(params.productId);
          }
        }
        next.set(params.videoId, updated);
        return next;
      });
    },
    [consentGranted, catalogVideos, catalogProducts]
  );

  const togglePreferredCategory = useCallback((catId: string) => {
    setPreferredCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  }, []);

  const toggleMustHaveReq = useCallback((id: string) => {
    setMustHaveRequirements((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const updateFairFeed = useCallback((partial: Partial<FairFeedControls>) => {
    setFairFeed((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetFairFeed = useCallback(() => {
    setFairFeed(DEFAULT_FAIRFEED);
  }, []);

  const signals = useMemo(() => Array.from(signalsMap.values()), [signalsMap]);

  const recommendations = useMemo<DisplayRecommendation[]>(() => {
    if (!configured) return computeRecommendations({ catalog: catalogProducts, signals, consentGranted, preferredCategoryIds, budgetLimitVnd, mustHaveRequirements, fairFeed, limit: 6 });
    if (!serverRecommendations) return [];
    return serverRecommendations.items.map(product => ({
      product: { ...product, description: null, attributes: {}, images: [] },
      source: 'server' as const,
      reason: explainRecommendation(serverRecommendations),
    }));
  }, [configured, serverRecommendations, catalogProducts, signals, consentGranted, preferredCategoryIds, budgetLimitVnd, mustHaveRequirements, fairFeed]);

  const toggleCompareProduct = useCallback(
    (productId: string) => {
      if (savedCompareIds.includes(productId)) {
        setSavedCompareIds((prev) => prev.filter((id) => id !== productId));
        showToast('Đã bỏ sản phẩm khỏi danh sách so sánh', 'info');
        return { added: false, limitReached: false };
      }
      if (savedCompareIds.length >= 4) {
        showToast('Chỉ so sánh tối đa 4 sản phẩm cùng lúc', 'warning');
        return { added: false, limitReached: true };
      }
      setSavedCompareIds((prev) => [...prev, productId]);
      showToast('Đã lưu vào So sánh thông minh', 'success');
      return { added: true, limitReached: false };
    },
    [savedCompareIds, showToast]
  );

  const refreshSellerApplication = useCallback(async () => {
    if (!activeOwnerId || previousOwnerId.current !== activeOwnerId ||
        !profile?.roles.some(role => role === 'customer' || role === 'seller') ||
        applicationSubmitOwner.current === activeOwnerId) return;
    const sequence = ++applicationRead.current;
    const result = await mobileApi.getSellerApplication();
    if (previousOwnerId.current !== activeOwnerId || applicationRead.current !== sequence) return;
    if (!result.ok) {
      setSellerApplicationStatus('error');
      return;
    }
    const status = result.data.application?.status ?? 'none';
    setSellerApplicationStatus(status);
    if (status === 'approved' && !profile.roles.includes('seller')) {
      const fresh = await mobileApi.getMe();
      if (fresh.ok && previousOwnerId.current === activeOwnerId && applicationRead.current === sequence && fresh.data.id === activeOwnerId) {
        setProfile(fresh.data);
      }
    }
  }, [activeOwnerId, profile]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void refreshSellerApplication();
    });
    return () => sub.remove();
  }, [refreshSellerApplication]);

  const applyForSeller = useCallback(async () => {
    if (!activeOwnerId || previousOwnerId.current !== activeOwnerId || applicationSubmitOwner.current) return;
    applicationSubmitOwner.current = activeOwnerId;
    applicationRead.current++;
    setSellerApplicationBusy(true);
    try {
      const result = await mobileApi.applySeller();
      if (previousOwnerId.current !== activeOwnerId) return;
      if (!result.ok) {
        showToast(result.error.message, 'error');
        return;
      }
      setSellerApplicationStatus(result.data.status);
      showToast('Đã gửi đơn đăng ký Người bán.', 'success');
    } finally {
      if (applicationSubmitOwner.current === activeOwnerId) {
        applicationSubmitOwner.current = null;
        setSellerApplicationBusy(false);
        void refreshSellerApplication();
      }
    }
  }, [activeOwnerId, showToast, refreshSellerApplication]);

  const saveSellerProduct = useCallback(async (id: string, patch: Record<string, unknown>) => {
    if (!activeOwnerId || previousOwnerId.current !== activeOwnerId) throw new Error('Phiên bán hàng đã thay đổi.');
    const result = await mobileApi.patchSellerProduct(id, patch);
    if (previousOwnerId.current !== activeOwnerId) throw new Error('Phiên bán hàng đã thay đổi.');
    if (!result.ok) {
      if (result.error.code === 'PRODUCT_NOT_READY') {
        throw new Error('Để mở bán, hãy thêm ảnh và chọn danh mục đang hoạt động.');
      }
      if (result.error.code === 'STOCK_CHANGED') {
        await reloadSeller();
        throw new Error('Tồn kho vừa thay đổi. Hãy đóng và mở lại sản phẩm để kiểm tra.');
      }
      throw new Error(result.error.message);
    }
    setSellerProducts(prev => prev.map(p => p.id === id ? result.data : p));
    void reloadCatalog();
    return result.data;
  }, [activeOwnerId, reloadCatalog, reloadSeller]);

  const createSellerDraftProduct = useCallback(async (input: Parameters<typeof mobileApi.postSellerProduct>[0]) => {
    if (!activeOwnerId || previousOwnerId.current !== activeOwnerId) throw new Error('Phiên bán hàng đã thay đổi.');
    const result = await mobileApi.postSellerProduct(input);
    if (previousOwnerId.current !== activeOwnerId) throw new Error('Phiên bán hàng đã thay đổi.');
    if (!result.ok) throw new Error(result.error.message);
    setSellerProducts(prev => [result.data, ...prev]);
    return result.data;
  }, [activeOwnerId]);

  const saveSellerVideo = useCallback(async (id: string, patch: { product_ids?: string[]; is_public?: boolean }) => {
    if (!activeOwnerId || previousOwnerId.current !== activeOwnerId) throw new Error('Phiên bán hàng đã thay đổi.');
    const result = await mobileApi.patchSellerVideo(id, patch);
    if (previousOwnerId.current !== activeOwnerId) throw new Error('Phiên bán hàng đã thay đổi.');
    if (!result.ok) throw new Error(result.error.message);
    setSellerVideos(prev => prev.map(v => v.id === id ? result.data : v));
    void reloadCatalog();
  }, [activeOwnerId, reloadCatalog]);
  const toggleSellerVideoPublic = useCallback(async (id: string) => {
    const video = sellerVideos.find(v => v.id === id);
    if (video?.upload_status === 'ready') await saveSellerVideo(id, { is_public: !video.is_public });
  }, [sellerVideos, saveSellerVideo]);
  const toggleSellerVideoProduct = useCallback(async (id: string, productId: string) => {
    const video = sellerVideos.find(v => v.id === id);
    if (video?.upload_status !== 'ready') return;
    const productIds = video.product_ids.includes(productId) ? video.product_ids.filter(p => p !== productId) : [...video.product_ids, productId];
    await saveSellerVideo(id, { product_ids: productIds });
  }, [sellerVideos, saveSellerVideo]);

  const advanceSellerOrderStatus = useCallback(async (id: string, currentStatus?: OrderStatus) => {
    const current = currentStatus ?? sellerOrders.find(order => order.id === id)?.status;
    const next = current === 'pending' ? 'confirmed' : current === 'confirmed' ? 'shipping' : current === 'shipping' ? 'delivered' : null;
    if (!next) return;
    const result = await mobileApi.patchSellerOrderStatus(id, next);
    if (previousOwnerId.current !== activeOwnerId) return;
    if (!result.ok) { showToast(result.error.message, 'error'); return; }
    setSellerOrders(prev => prev.map(order => order.id === id ? { ...order, status: result.data.status } : order));
  }, [activeOwnerId, sellerOrders, showToast]);

  const value: AppStoreValue = {
    authStatus,
    authError,
    sessionExpired,
    profile,
    reloadSession,
    signIn,
    signUp,
    signOut,
    updateProfileName,
    requestPasswordRecovery,
    establishRecoverySession,
    completePasswordReset,
    cartItems,
    addToCart,
    updateCartQty,
    removeCartItem,
    addresses,
    addAddress,
    updateAddress,
    removeAddress,
    checkoutOwnerScope,
    orders,
    rememberBuyerOrder,
    rememberBuyerSummaries,
    reloadCommerce,
    reloadSeller,
    reloadCatalog,
    catalogError,
    catalogCategories,
    sellerOrders,
    cancelOrder,
    consentGranted,
    setConsentGranted,
    signals,
    recordSignal,
    clearSignals,
    preferredCategoryIds,
    togglePreferredCategory,
    budgetLimitVnd,
    setBudgetLimitVnd,
    mustHaveRequirements,
    toggleMustHaveReq,
    fairFeed,
    updateFairFeed,
    resetFairFeed,
    recommendations,
    savedCompareIds,
    toggleCompareProduct,
    setCompareIds: setSavedCompareIds,
    catalogProducts,
    allCatalogProducts: catalogProducts,
    catalogVideos,
    videoFeedLoading: videoFeed.loading,
    videoFeedError: videoFeed.error,
    videoFeedHasMore: videoFeed.nextCursor !== null,
    loadMoreVideos: videoPager.loadMore,
    retryVideoFeed: videoPager.retry,
    sellerApplicationStatus,
    sellerApplicationBusy,
    refreshSellerApplication,
    applyForSeller,
    sellerProducts,
    saveSellerProduct,
    createSellerDraftProduct,
    sellerVideos,
    toggleSellerVideoPublic,
    toggleSellerVideoProduct,
    advanceSellerOrderStatus,
    toast,
    showToast,
  };

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppStoreProvider');
  return ctx;
}
