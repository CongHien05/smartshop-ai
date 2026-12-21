import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import * as Linking from 'expo-linking';
import type {
  CartItem,
  Category,
  OrderSummary,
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
import { MOCK_CATEGORIES, MOCK_PRODUCTS, MOCK_SHOPS, MOCK_VIDEOS } from '@/lib/mocks/catalog';
import {
  DEFAULT_FAIRFEED,
  computeRecommendations,
  type VideoSignal,
  type RecommendedProductItem,
} from '@/lib/recommendation-engine';
import { clampCartQuantity } from '@/lib/commerce/cart-logic';
import {
  formatMobileShopFallback,
  mergeUniqueMobileById,
} from '@/lib/commerce/v8-helpers';
import {
  DEFAULT_LOCAL_DEVICE_PREFS,
  loadLocalDevicePrefs,
  saveLocalDevicePrefs,
  type LocalDevicePrefs,
  type MobileVideoBookmark,
  type SeasonalThemeMode,
} from '@/lib/local-device-prefs';
import {
  describeApiError,
  mobileApi,
  isRealModeConfigured,
  mobileAuth,
  onMobileSessionInvalidated,
} from '@/lib/api/client';
import { MOBILE_AUTH_EMAIL_PATH, type RecoveryDeepLinkPayload } from '@/lib/auth/auth-core';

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
  isRealMode: boolean;
  cartItems: CartItem[];
  addToCart: (product: ProductCard, qty?: number) => Promise<boolean>;
  setCartQuantity: (product: ProductCard, qty: number) => Promise<boolean>;
  updateCartQty: (cartItemId: string, qty: number) => void;
  removeCartItem: (cartItemId: string) => void;
  addresses: Address[];
  addAddress: (addr: Omit<Address, 'id'>) => Promise<boolean>;
  updateAddress: (id: string, patch: Omit<Address, 'id'>) => Promise<boolean>;
  removeAddress: (id: string) => void;
  checkoutOwnerScope: string;
  orders: OrderDetail[];
  reloadSeller: () => Promise<void>;
  reloadCommerce: () => Promise<void>;
  reloadCatalog: () => Promise<void>;
  catalogError: string | null;
  catalogNextCursor: string | null;
  loadingMoreCatalog: boolean;
  loadMoreCatalog: () => Promise<void>;
  catalogCategories: Category[];
  shopNamesById: Record<string, string>;
  ensureShopName: (shopId: string) => Promise<string | null>;
  sellerOrders: OrderSummary[];
  cancelOrder: (orderId: string) => void;
  // Personalization, FairFeed, Budget, Compare, Local Device Prefs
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
  recommendations: RecommendedProductItem[];
  recommendationMeta: Pick<
    RecommendationResult,
    'strategy' | 'personalized' | 'fallback_reason' | 'model_version' | 'catalog_version'
  > | null;
  savedCompareIds: string[];
  toggleCompareProduct: (productId: string) => { added: boolean; limitReached: boolean };
  setCompareIds: (ids: string[]) => void;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => void;
  recentlyViewedIds: string[];
  recordRecentlyViewed: (productId: string) => void;
  clearRecentlyViewed: () => void;
  likedVideoIds: string[];
  toggleLikedVideo: (videoId: string) => void;
  videoBookmarks: MobileVideoBookmark[];
  pinVideoMoment: (videoId: string, timestampSec: number, label: string) => void;
  seasonalTheme: SeasonalThemeMode;
  setSeasonalTheme: (theme: SeasonalThemeMode) => void;
  // Catalog synced with Seller mutations
  catalogProducts: ProductDetail[];
  allCatalogProducts: ProductDetail[];
  catalogVideos: VideoCard[];
  // Seller Portal
  sellerApplicationStatus: 'none' | 'pending';
  applyForSeller: () => Promise<void>;
  sellerProducts: SellerProduct[];
  toggleSellerProductStatus: (id: string) => void;
  updateSellerProductStock: (id: string, delta: number) => void;
  updateSellerProductDetails: (
    id: string,
    patch: { name: string; priceAmount: string; description: string }
  ) => void;
  createSellerDraftProduct: (params: { name: string; priceAmount: string; categoryId: string }) => void;
  sellerVideos: SellerVideo[];
  toggleSellerVideoPublic: (id: string) => void;
  toggleSellerVideoProduct: (videoId: string, productId: string) => void;
  advanceSellerOrderStatus: (orderId: string) => void;
  // Toast
  toast: ToastState | null;
  showToast: (message: string, type?: ToastState['type']) => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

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
  const configured = isRealModeConfigured();
  const [fairFeed, setFairFeed] = useState<FairFeedControls>(DEFAULT_FAIRFEED);
  const [savedCompareIds, setSavedCompareIds] = useState<string[]>(
    configured ? [] : ['prod-01', 'prod-09']
  );

  const [sellerApplicationStatus, setSellerApplicationStatus] = useState<'none' | 'pending'>('none');
  const [sellerProducts, setSellerProducts] = useState<SellerProduct[]>([]);
  const [sellerVideos, setSellerVideos] = useState<SellerVideo[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [catalogCategories, setCatalogCategories] = useState<Category[]>(configured ? [] : MOCK_CATEGORIES);
  const [catalogProducts, setCatalogProducts] = useState<ProductDetail[]>(configured ? [] : MOCK_PRODUCTS);
  const [catalogVideos, setCatalogVideos] = useState<VideoCard[]>(configured ? [] : MOCK_VIDEOS);
  const [catalogNextCursor, setCatalogNextCursor] = useState<string | null>(null);
  const [loadingMoreCatalog, setLoadingMoreCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [shopNamesById, setShopNamesById] = useState<Record<string, string>>(() =>
    configured
      ? {}
      : Object.fromEntries(MOCK_SHOPS.map((s) => [s.id, s.name]))
  );
  const shopRequestsInFlight = useRef<Map<string, Promise<string | null>>>(new Map());
  const shopNamesRef = useRef<Record<string, string>>(shopNamesById);
  useEffect(() => {
    shopNamesRef.current = shopNamesById;
  }, [shopNamesById]);

  const [localPrefs, setLocalPrefs] = useState<LocalDevicePrefs>(DEFAULT_LOCAL_DEVICE_PREFS);
  const [prefsHydratedScope, setPrefsHydratedScope] = useState<string | null>(null);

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
    setSellerApplicationStatus('none');
    setSellerProducts([]);
    setSellerVideos([]);
    setConsentState(false);
    setSignalsMap(new Map());
    setPreferredCategoryIds([]);
    setBudgetLimitVnd(null);
    setMustHaveRequirements([]);
    setFairFeed(DEFAULT_FAIRFEED);
    setSavedCompareIds(configured ? [] : ['prod-01', 'prod-09']);
    setLocalPrefs(DEFAULT_LOCAL_DEVICE_PREFS);
    setPrefsHydratedScope(null);
    setToast(null);
  }, [activeOwnerId, configured]);

  const checkoutOwnerScope = (configured ? 'real:' : 'demo:') + (activeOwnerId ?? 'guest');

  useEffect(() => {
    let active = true;
    void loadLocalDevicePrefs(checkoutOwnerScope).then((loaded) => {
      if (!active) return;
      setLocalPrefs(loaded);
      setPrefsHydratedScope(checkoutOwnerScope);
    });
    return () => {
      active = false;
    };
  }, [checkoutOwnerScope]);

  const updateLocalPrefs = useCallback(
    (updater: (prev: LocalDevicePrefs) => LocalDevicePrefs) => {
      setLocalPrefs((prev) => {
        const next = updater(prev);
        if (prefsHydratedScope === checkoutOwnerScope) {
          void saveLocalDevicePrefs(checkoutOwnerScope, next);
        }
        return next;
      });
    },
    [checkoutOwnerScope, prefsHydratedScope]
  );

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
          }
        });
      }
    });
    return () => sub.remove();
  }, [authStatus]);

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
      const redirectUrl = Linking.createURL(MOBILE_AUTH_EMAIL_PATH.confirmation);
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

  const ensureShopName = useCallback(
    async (shopId: string): Promise<string | null> => {
      const cleanId = shopId.trim();
      if (!cleanId) return null;
      if (shopNamesRef.current[cleanId]) return shopNamesRef.current[cleanId];
      if (!configured) {
        const mock = MOCK_SHOPS.find((s) => s.id === cleanId);
        return mock?.name ?? formatMobileShopFallback(cleanId);
      }
      const pending = shopRequestsInFlight.current.get(cleanId);
      if (pending) return pending;

      const promise = mobileApi
        .getShop(cleanId)
        .then((res) => {
          if (res.ok && res.data.shop.name) {
            const resolvedName = res.data.shop.name;
            setShopNamesById((prev) =>
              prev[cleanId] === resolvedName ? prev : { ...prev, [cleanId]: resolvedName }
            );
            return resolvedName;
          }
          return null;
        })
        .catch(() => null)
        .finally(() => {
          shopRequestsInFlight.current.delete(cleanId);
        });

      shopRequestsInFlight.current.set(cleanId, promise);
      return promise;
    },
    [configured]
  );

  const reloadCatalog = useCallback(async () => {
    if (!configured) return;
    const [cats, products, videos] = await Promise.all([
      mobileApi.getCategories(), mobileApi.getProducts(), mobileApi.getVideoFeed(),
    ]);
    setCatalogError(!cats.ok ? cats.error.message : !products.ok ? products.error.message : !videos.ok ? videos.error.message : null);
    if (cats.ok) setCatalogCategories(cats.data.items);
    if (products.ok) {
      setCatalogProducts(products.data.items.map(product => ({ ...product, description: null, attributes: {}, images: [] })));
      setCatalogNextCursor(products.data.next_cursor ?? null);
    }
    if (videos.ok) setCatalogVideos(videos.data.items.map(video => ({
      ...video, media_kind: 'backend_signed', is_demo_placeholder: false, playback_url: '', product_ids: [],
    })));
  }, [configured]);

  const loadMoreCatalog = useCallback(async () => {
    if (!configured || !catalogNextCursor || loadingMoreCatalog) return;
    setLoadingMoreCatalog(true);
    try {
      const next = await mobileApi.getProducts({ cursor: catalogNextCursor });
      if (!next.ok) {
        showToast(next.error.message, 'error');
        return;
      }
      const incoming = next.data.items.map((product) => ({
        ...product,
        description: null,
        attributes: {},
        images: [],
      }));
      setCatalogProducts((prev) => mergeUniqueMobileById(prev, incoming));
      setCatalogNextCursor(next.data.next_cursor ?? null);
    } finally {
      setLoadingMoreCatalog(false);
    }
  }, [catalogNextCursor, configured, loadingMoreCatalog, showToast]);

  useEffect(() => {
    if (!configured) return;
    const uniqueShopIds = Array.from(
      new Set([
        ...catalogProducts.map((p) => p.shop_id),
        ...catalogVideos.map((v) => v.shop_id),
        ...cartItems.map((c) => c.shop_id),
        ...orders.map((o) => o.shop_id),
        ...sellerProducts.map((p) => p.shop_id),
      ])
    ).filter((id) => Boolean(id) && !shopNamesRef.current[id]);
    if (uniqueShopIds.length === 0) return;
    void Promise.all(uniqueShopIds.slice(0, 12).map((id) => ensureShopName(id)));
  }, [configured, catalogProducts, catalogVideos, cartItems, orders, sellerProducts, ensureShopName]);

  useEffect(() => {
    const start = setTimeout(() => { void reloadCatalog(); }, 0);
    return () => clearTimeout(start);
  }, [reloadCatalog]);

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
        setOrders(details.flatMap(result => result.ok ? [result.data] : []));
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
    const [products, videos, incoming] = await Promise.all([mobileApi.getSellerProducts(), mobileApi.getSellerVideos(), mobileApi.getSellerOrders()]);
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
  const setCartQuantity = useCallback(async (product: ProductCard, qty: number) => {
    if (!product.in_stock) { showToast('Sản phẩm tạm hết hàng.', 'warning'); return false; }
    return writeCart(product.id, () => Math.max(1, qty));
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

  const cancelOrder = useCallback(async (id: string) => {
    const result = await mobileApi.cancelOrder(id);
    if (previousOwnerId.current !== activeOwnerId) return;
    if (!result.ok) { showToast(result.error.message, 'error'); return; }
    const refreshed = await mobileApi.getOrderDetail(id);
    if (refreshed.ok && previousOwnerId.current === activeOwnerId) {
      setOrders(prev => prev.map(o => o.id === id ? refreshed.data : o));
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

  const recommendationMeta = useMemo(() => {
    if (!configured || !serverRecommendations) return null;
    return {
      strategy: serverRecommendations.strategy,
      personalized: serverRecommendations.personalized,
      fallback_reason: serverRecommendations.fallback_reason,
      model_version: serverRecommendations.model_version,
      catalog_version: serverRecommendations.catalog_version,
    };
  }, [configured, serverRecommendations]);

  const recommendations = useMemo<RecommendedProductItem[]>(() => {
    if (!configured) return computeRecommendations({ catalog: catalogProducts, signals, consentGranted, preferredCategoryIds, budgetLimitVnd, mustHaveRequirements, fairFeed, limit: 6 });
    return (serverRecommendations?.items ?? []).map(product => ({
      product: { ...product, description: null, attributes: {}, images: [] },
      rawScore: 0, score: 0, reason: '', matchedCategory: '',
      contributions: [], budgetStatus: 'unset', missingInfo: [],
      isRealApi: true,
    }));
  }, [configured, serverRecommendations, catalogProducts, signals, consentGranted, preferredCategoryIds, budgetLimitVnd, mustHaveRequirements, fairFeed]);

  const toggleWishlist = useCallback(
    (productId: string) => {
      const exists = localPrefs.wishlistIds.includes(productId);
      updateLocalPrefs((prev) => ({
        ...prev,
        wishlistIds: exists
          ? prev.wishlistIds.filter((id) => id !== productId)
          : [productId, ...prev.wishlistIds].slice(0, 50),
      }));
      showToast(exists ? 'Đã bỏ khỏi danh sách yêu thích trên thiết bị' : 'Đã lưu sản phẩm yêu thích trên thiết bị', 'info');
    },
    [localPrefs.wishlistIds, showToast, updateLocalPrefs]
  );

  const recordRecentlyViewed = useCallback(
    (productId: string) => {
      if (!productId) return;
      updateLocalPrefs((prev) => ({
        ...prev,
        recentlyViewedIds: [productId, ...prev.recentlyViewedIds.filter((id) => id !== productId)].slice(0, 10),
      }));
    },
    [updateLocalPrefs]
  );

  const clearRecentlyViewed = useCallback(() => {
    updateLocalPrefs((prev) => ({ ...prev, recentlyViewedIds: [] }));
    showToast('Đã xóa lịch sử sản phẩm vừa xem', 'info');
  }, [showToast, updateLocalPrefs]);

  const toggleLikedVideo = useCallback(
    (videoId: string) => {
      updateLocalPrefs((prev) => {
        const exists = prev.likedVideoIds.includes(videoId);
        return {
          ...prev,
          likedVideoIds: exists
            ? prev.likedVideoIds.filter((id) => id !== videoId)
            : [videoId, ...prev.likedVideoIds].slice(0, 100),
        };
      });
    },
    [updateLocalPrefs]
  );

  const pinVideoMoment = useCallback(
    (videoId: string, timestampSec: number, label: string) => {
      const rounded = Math.max(0, Math.round(timestampSec));
      updateLocalPrefs((prev) => ({
        ...prev,
        videoBookmarks: [
          {
            videoId,
            timestampSec: rounded,
            label,
            createdAt: new Date().toISOString(),
          },
          ...prev.videoBookmarks.filter(
            (b) => !(b.videoId === videoId && Math.abs(b.timestampSec - rounded) <= 2)
          ),
        ].slice(0, 30),
      }));
      showToast(`Đã ghim khoảnh khắc tại giây ${rounded}s`, 'success');
    },
    [showToast, updateLocalPrefs]
  );

  const setSeasonalTheme = useCallback(
    (theme: SeasonalThemeMode) => {
      updateLocalPrefs((prev) => ({ ...prev, seasonalTheme: theme }));
    },
    [updateLocalPrefs]
  );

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

  const applyForSeller = useCallback(async () => {
    const result = await mobileApi.applySeller();
    if (previousOwnerId.current !== activeOwnerId) return;
    if (!result.ok) {
      if (result.error.code === 'APPLICATION_PENDING') setSellerApplicationStatus('pending');
      showToast(result.error.message, 'error');
      return;
    }
    if (result.data.status === 'pending') setSellerApplicationStatus('pending');
    showToast('Đã gửi đơn đăng ký Người bán.', 'success');
  }, [activeOwnerId, showToast]);

  const saveSellerProduct = useCallback(async (id: string, patch: Record<string, unknown>) => {
    const result = await mobileApi.patchSellerProduct(id, patch);
    if (previousOwnerId.current !== activeOwnerId) return;
    if (!result.ok) { showToast(result.error.message, 'error'); return; }
    setSellerProducts(prev => prev.map(p => p.id === id ? result.data : p));
    void reloadCatalog();
  }, [activeOwnerId, showToast, reloadCatalog]);
  const toggleSellerProductStatus = useCallback((id: string) => {
    const product = sellerProducts.find(p => p.id === id);
    if (product) void saveSellerProduct(id, { status: product.status === 'active' ? 'hidden' : 'active' });
  }, [sellerProducts, saveSellerProduct]);
  const updateSellerProductDetails = useCallback((id: string, patch: { name: string; priceAmount: string; description: string }) => {
    void saveSellerProduct(id, { name: patch.name.trim(), price_amount: patch.priceAmount, description: patch.description.trim() || null });
  }, [saveSellerProduct]);
  const updateSellerProductStock = useCallback((id: string, delta: number) => {
    const product = sellerProducts.find(p => p.id === id);
    if (product) void saveSellerProduct(id, { stock_quantity: Math.max(0, product.stock_quantity + delta), expected_stock_quantity: product.stock_quantity });
  }, [sellerProducts, saveSellerProduct]);
  const createSellerDraftProduct = useCallback(async (params: { name: string; priceAmount: string; categoryId: string }) => {
    const result = await mobileApi.postSellerProduct({ name: params.name.trim(), price_amount: params.priceAmount, category_id: params.categoryId });
    if (previousOwnerId.current !== activeOwnerId) return;
    if (!result.ok) { showToast(result.error.message, 'error'); return; }
    setSellerProducts(prev => [result.data, ...prev]);
    showToast('Đã tạo sản phẩm nháp.', 'success');
  }, [activeOwnerId, showToast]);

  const saveSellerVideo = useCallback(async (id: string, patch: { product_ids?: string[]; is_public?: boolean }) => {
    const result = await mobileApi.patchSellerVideo(id, patch);
    if (previousOwnerId.current !== activeOwnerId) return;
    if (!result.ok) { showToast(result.error.message, 'error'); return; }
    setSellerVideos(prev => prev.map(v => v.id === id ? result.data : v));
    void reloadCatalog();
  }, [activeOwnerId, showToast, reloadCatalog]);
  const toggleSellerVideoPublic = useCallback((id: string) => {
    const video = sellerVideos.find(v => v.id === id);
    if (video) void saveSellerVideo(id, { is_public: !video.is_public });
  }, [sellerVideos, saveSellerVideo]);
  const toggleSellerVideoProduct = useCallback((id: string, productId: string) => {
    const video = sellerVideos.find(v => v.id === id);
    if (!video) return;
    const productIds = video.product_ids.includes(productId) ? video.product_ids.filter(p => p !== productId) : [...video.product_ids, productId];
    void saveSellerVideo(id, { product_ids: productIds });
  }, [sellerVideos, saveSellerVideo]);

  const advanceSellerOrderStatus = useCallback(async (id: string) => {
    const current = sellerOrders.find(order => order.id === id)?.status;
    const next = current === 'pending' ? 'confirmed' : current === 'confirmed' ? 'shipping' : current === 'shipping' ? 'delivered' : null;
    if (!next) return;
    const result = await mobileApi.patchSellerOrderStatus(id, next);
    if (previousOwnerId.current !== activeOwnerId) return;
    if (!result.ok) { showToast(result.error.message, 'error'); return; }
    setSellerOrders(prev => prev.map(order => order.id === id ? { ...order, status: next } : order));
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
    isRealMode: configured,
    cartItems,
    addToCart,
    setCartQuantity,
    updateCartQty,
    removeCartItem,
    addresses,
    addAddress,
    updateAddress,
    removeAddress,
    checkoutOwnerScope,
    orders,
    reloadCommerce,
    reloadSeller,
    reloadCatalog,
    catalogError,
    catalogNextCursor,
    loadingMoreCatalog,
    loadMoreCatalog,
    catalogCategories,
    shopNamesById,
    ensureShopName,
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
    recommendationMeta,
    savedCompareIds,
    toggleCompareProduct,
    setCompareIds: setSavedCompareIds,
    wishlistIds: localPrefs.wishlistIds,
    toggleWishlist,
    recentlyViewedIds: localPrefs.recentlyViewedIds,
    recordRecentlyViewed,
    clearRecentlyViewed,
    likedVideoIds: localPrefs.likedVideoIds,
    toggleLikedVideo,
    videoBookmarks: localPrefs.videoBookmarks,
    pinVideoMoment,
    seasonalTheme: localPrefs.seasonalTheme,
    setSeasonalTheme,
    catalogProducts,
    allCatalogProducts: catalogProducts,
    catalogVideos,
    sellerApplicationStatus,
    applyForSeller,
    sellerProducts,
    toggleSellerProductStatus,
    updateSellerProductStock,
    updateSellerProductDetails,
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
