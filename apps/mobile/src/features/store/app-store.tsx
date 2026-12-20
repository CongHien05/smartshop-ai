import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import * as Linking from 'expo-linking';
import type {
  CartItem,
  Address,
  OrderDetail,
  Profile,
  FairFeedControls,
  SellerProduct,
  SellerVideo,
  PaymentMethod,
  ProductCard,
  ProductDetail,
  VideoCard,
} from '@/lib/types';
import {
  INITIAL_CART_ITEMS,
  INITIAL_ADDRESSES,
  INITIAL_ORDERS,
  INITIAL_SELLER_PRODUCTS,
  INITIAL_SELLER_VIDEOS,
  MOCK_PRODUCTS,
  MOCK_VIDEOS,
} from '@/lib/mocks/catalog';
import {
  DEFAULT_FAIRFEED,
  computeRecommendations,
  type VideoSignal,
  type RecommendedProductItem,
} from '@/lib/recommendation-engine';
import {
  clampCartQuantity,
  executeSellerScopedCheckout,
  upsertCartItemList,
} from '@/lib/commerce/cart-logic';
import {
  mergeCatalogProducts,
  mergeCatalogVideos,
  syncCartWithCatalog,
} from '@/lib/commerce/catalog-sync';
import {
  describeApiError,
  mobileApi,
  mobileAuth,
  onMobileSessionInvalidated,
} from '@/lib/api/client';
import type { RecoveryDeepLinkPayload } from '@/lib/auth/auth-core';
import { generateIdempotencyKey } from '@/lib/utils';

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
  addToCart: (product: ProductCard, qty?: number) => void;
  updateCartQty: (cartItemId: string, qty: number) => void;
  removeCartItem: (cartItemId: string) => void;
  addresses: Address[];
  addAddress: (addr: Omit<Address, 'id'>) => void;
  updateAddress: (id: string, patch: Omit<Address, 'id'>) => void;
  removeAddress: (id: string) => void;
  checkoutOwnerScope: string;
  orders: OrderDetail[];
  placeSellerCheckout: (params: {
    shopId: string;
    addressId: string;
    paymentMethod: PaymentMethod;
    idempotencyKey?: string;
  }) => { ok: boolean; orderId?: string; error?: string };
  cancelOrder: (orderId: string) => void;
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
  recommendations: RecommendedProductItem[];
  savedCompareIds: string[];
  toggleCompareProduct: (productId: string) => { added: boolean; limitReached: boolean };
  setCompareIds: (ids: string[]) => void;
  // Catalog synced with Seller mutations
  catalogProducts: ProductDetail[];
  allCatalogProducts: ProductDetail[];
  catalogVideos: VideoCard[];
  // Seller Portal
  sellerApplicationStatus: 'none' | 'pending';
  applyForSeller: () => { ok: boolean; code?: string };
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

  const [cartItems, setCartItems] = useState<CartItem[]>(INITIAL_CART_ITEMS);
  const [addresses, setAddresses] = useState<Address[]>(INITIAL_ADDRESSES);
  const [orders, setOrders] = useState<OrderDetail[]>(INITIAL_ORDERS);

  // Privacy: behavior tracking opt-in defaults to OFF
  const [consentGranted, setConsentState] = useState(false);
  const [signalsMap, setSignalsMap] = useState<Map<string, VideoSignal>>(new Map());
  const [preferredCategoryIds, setPreferredCategoryIds] = useState<string[]>([]);
  const [budgetLimitVnd, setBudgetLimitVnd] = useState<number | null>(null);
  const [mustHaveRequirements, setMustHaveRequirements] = useState<string[]>([]);
  const [fairFeed, setFairFeed] = useState<FairFeedControls>(DEFAULT_FAIRFEED);
  const [savedCompareIds, setSavedCompareIds] = useState<string[]>(['prod-01', 'prod-09']);

  const [sellerApplicationStatus, setSellerApplicationStatus] = useState<'none' | 'pending'>('none');
  const [sellerProducts, setSellerProducts] = useState<SellerProduct[]>(INITIAL_SELLER_PRODUCTS);
  const [sellerVideos, setSellerVideos] = useState<SellerVideo[]>(INITIAL_SELLER_VIDEOS);
  const [toast, setToast] = useState<ToastState | null>(null);
  const idSeqRef = useRef(100);
  const submittedKeysRef = useRef<Map<string, string>>(new Map());

  const activeOwnerId = authStatus === 'authenticated' ? profile?.id ?? null : null;
  const previousOwnerId = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (previousOwnerId.current === activeOwnerId) return;
    previousOwnerId.current = activeOwnerId;
    submittedKeysRef.current.clear();
    setCartItems(INITIAL_CART_ITEMS);
    setAddresses(INITIAL_ADDRESSES);
    setOrders(INITIAL_ORDERS);
    setSellerApplicationStatus('none');
    setSellerProducts(INITIAL_SELLER_PRODUCTS);
    setSellerVideos(INITIAL_SELLER_VIDEOS);
    setConsentState(false);
    setSignalsMap(new Map());
    setPreferredCategoryIds([]);
    setBudgetLimitVnd(null);
    setMustHaveRequirements([]);
    setFairFeed(DEFAULT_FAIRFEED);
    setSavedCompareIds(['prod-01', 'prod-09']);
    setToast(null);
  }, [activeOwnerId]);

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
      const redirectUrl = Linking.createURL('auth/login');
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
    submittedKeysRef.current.clear();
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
    const redirectTo = Linking.createURL('auth/reset-password');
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

  const addToCart = useCallback(
    (product: ProductCard, qty = 1) => {
      if (!product.in_stock) {
        showToast('Sản phẩm tạm hết hàng', 'warning');
        return;
      }
      setCartItems((prev) => {
        const res = upsertCartItemList(prev, product, qty, () => {
          idSeqRef.current += 1;
          return `ci-${Date.now()}-${idSeqRef.current}`;
        });
        return res.items;
      });
      showToast(`Đã thêm "${product.name}" vào giỏ hàng`, 'success');
    },
    [showToast]
  );

  const updateCartQty = useCallback((cartItemId: string, qty: number) => {
    const safeQty = clampCartQuantity(qty);
    if (safeQty <= 0) {
      setCartItems((prev) => prev.filter((i) => i.id !== cartItemId));
      return;
    }
    setCartItems((prev) =>
      prev.map((i) => (i.id === cartItemId ? { ...i, quantity: safeQty } : i))
    );
  }, []);

  const removeCartItem = useCallback((cartItemId: string) => {
    setCartItems((prev) => prev.filter((i) => i.id !== cartItemId));
  }, []);

  const addAddress = useCallback(
    (addr: Omit<Address, 'id'>) => {
      idSeqRef.current += 1;
      const next: Address = { ...addr, id: `addr-${Date.now()}-${idSeqRef.current}` };
      setAddresses((prev) => [next, ...prev]);
      showToast('Đã lưu địa chỉ giao hàng mới', 'success');
    },
    [showToast]
  );

  const updateAddress = useCallback(
    (id: string, patch: Omit<Address, 'id'>) => {
      setAddresses((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
      showToast('Đã cập nhật địa chỉ giao hàng', 'success');
    },
    [showToast]
  );

  const removeAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      showToast('Đã xóa địa chỉ giao hàng', 'info');
    },
    [showToast]
  );

  const checkoutOwnerScope = `demo:${activeOwnerId ?? 'guest'}`;

  const mergedCatalog = useMemo(
    () => mergeCatalogProducts(MOCK_PRODUCTS, sellerProducts),
    [sellerProducts]
  );

  const catalogVideos = useMemo(
    () => mergeCatalogVideos(MOCK_VIDEOS, sellerVideos),
    [sellerVideos]
  );

  const syncedCartItems = useMemo(
    () => syncCartWithCatalog(cartItems, mergedCatalog),
    [cartItems, mergedCatalog]
  );

  const placeSellerCheckout = useCallback(
    (params: {
      shopId: string;
      addressId: string;
      paymentMethod: PaymentMethod;
      idempotencyKey?: string;
    }) => {
      const key = params.idempotencyKey || generateIdempotencyKey();
      const addr = addresses.find((a) => a.id === params.addressId) ?? addresses[0];
      const result = executeSellerScopedCheckout({
        cartItems: syncedCartItems,
        shopId: params.shopId,
        address: addr,
        paymentMethod: params.paymentMethod,
        idempotencyKey: key,
        submittedKeyMap: submittedKeysRef.current,
        orderIdFactory: () => {
          idSeqRef.current += 1;
          return `order-${Date.now().toString().slice(-5)}-${idSeqRef.current}`;
        },
      });

      if (!result.ok) {
        return { ok: false, error: result.error };
      }
      if (!result.deduplicated && result.newOrder) {
        setOrders((prev) => [result.newOrder!, ...prev]);
        setCartItems(result.nextCartItems);
      }
      return { ok: true, orderId: result.orderId };
    },
    [syncedCartItems, addresses]
  );

  const cancelOrder = useCallback(
    (orderId: string) => {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId && o.status === 'pending' ? { ...o, status: 'cancelled' } : o))
      );
      showToast('Đã hủy đơn hàng', 'info');
    },
    [showToast]
  );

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
        new Set(mergedCatalog.allProducts.filter((p) => productIds.includes(p.id)).map((p) => p.category_id))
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
    [consentGranted, catalogVideos, mergedCatalog.allProducts]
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

  const recommendations = useMemo(
    () =>
      computeRecommendations({
        catalog: mergedCatalog.visibleProducts,
        signals,
        consentGranted,
        preferredCategoryIds,
        budgetLimitVnd,
        mustHaveRequirements,
        fairFeed,
        limit: 6,
      }),
    [
      mergedCatalog.visibleProducts,
      signals,
      consentGranted,
      preferredCategoryIds,
      budgetLimitVnd,
      mustHaveRequirements,
      fairFeed,
    ]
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

  const applyForSeller = useCallback(() => {
    if (sellerApplicationStatus === 'pending') {
      showToast('Bạn đã có đơn đăng ký đang chờ duyệt (APPLICATION_PENDING)', 'warning');
      return { ok: false, code: 'APPLICATION_PENDING' };
    }
    setSellerApplicationStatus('pending');
    showToast('Đã gửi đơn đăng ký Seller (pending) — chờ Admin xét duyệt trên Web', 'success');
    return { ok: true };
  }, [sellerApplicationStatus, showToast]);

  const toggleSellerProductStatus = useCallback((id: string) => {
    setSellerProducts((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, status: p.status === 'active' ? 'hidden' : 'active' } : p
      )
    );
  }, []);

  const updateSellerProductDetails = useCallback(
    (id: string, patch: { name: string; priceAmount: string; description: string }) => {
      const cleanName = patch.name.trim();
      const priceNum = Number(patch.priceAmount.replace(/[^\d]/g, ''));
      if (!cleanName || !Number.isFinite(priceNum) || priceNum <= 0) {
        showToast('Tên sản phẩm hoặc giá VND chưa hợp lệ', 'warning');
        return;
      }
      setSellerProducts((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                name: cleanName,
                price_amount: String(priceNum),
                description: patch.description.trim() || p.description,
              }
            : p
        )
      );
      showToast('Đã cập nhật thông tin sản phẩm', 'success');
    },
    [showToast]
  );

  const updateSellerProductStock = useCallback((id: string, delta: number) => {
    setSellerProducts((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const nextQty = Math.max(0, p.stock_quantity + delta);
        return { ...p, stock_quantity: nextQty, in_stock: nextQty > 0 };
      })
    );
  }, []);

  const createSellerDraftProduct = useCallback(
    (params: { name: string; priceAmount: string; categoryId: string }) => {
      const cleanName = params.name.trim();
      const priceNum = Number(params.priceAmount.replace(/[^\d]/g, ''));
      if (!cleanName || !Number.isFinite(priceNum) || priceNum <= 0) {
        showToast('Tên sản phẩm hoặc giá VND chưa hợp lệ', 'warning');
        return;
      }
      idSeqRef.current += 1;
      const next: SellerProduct = {
        id: `prod-draft-${Date.now().toString().slice(-4)}-${idSeqRef.current}`,
        shop_id: 'shop-01',
        category_id: params.categoryId,
        name: cleanName,
        price_amount: String(priceNum),
        thumbnail_url: null,
        in_stock: false,
        stock_quantity: 0,
        status: 'draft',
        moderation_hidden: false,
        description: 'Bản nháp tạo từ Seller Mobile.',
        attributes: {},
        images: [],
      };
      setSellerProducts((prev) => [next, ...prev]);
      showToast('Đã tạo bản nháp sản phẩm', 'success');
    },
    [showToast]
  );

  const toggleSellerVideoPublic = useCallback((id: string) => {
    setSellerVideos((prev) =>
      prev.map((v) => (v.id === id ? { ...v, is_public: !v.is_public } : v))
    );
  }, []);

  const toggleSellerVideoProduct = useCallback((videoId: string, productId: string) => {
    setSellerVideos((prev) =>
      prev.map((v) => {
        if (v.id !== videoId) return v;
        const exists = v.product_ids.includes(productId);
        return {
          ...v,
          product_ids: exists
            ? v.product_ids.filter((id) => id !== productId)
            : [...v.product_ids, productId],
        };
      })
    );
  }, []);

  const advanceSellerOrderStatus = useCallback(
    (orderId: string) => {
      const nextStep: Record<string, OrderDetail['status'] | undefined> = {
        pending: 'confirmed',
        confirmed: 'shipping',
        shipping: 'delivered',
      };
      setOrders((prev) =>
        prev.map((o) => {
          if (o.id !== orderId) return o;
          const next = nextStep[o.status];
          return next ? { ...o, status: next } : o;
        })
      );
      showToast('Đã cập nhật trạng thái đơn hàng', 'success');
    },
    [showToast]
  );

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
    cartItems: syncedCartItems,
    addToCart,
    updateCartQty,
    removeCartItem,
    addresses,
    addAddress,
    updateAddress,
    removeAddress,
    checkoutOwnerScope,
    orders,
    placeSellerCheckout,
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
    catalogProducts: mergedCatalog.visibleProducts,
    allCatalogProducts: mergedCatalog.allProducts,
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
