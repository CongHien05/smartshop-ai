import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  DEMO_CUSTOMER_PROFILE,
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
  setCartProductQuantityAbsolute,
  upsertCartItemList,
} from '@/lib/commerce/cart-logic';
import {
  mergeCatalogProducts,
  mergeCatalogVideos,
  syncCartWithCatalog,
} from '@/lib/commerce/catalog-sync';
import {
  pruneVideoProductDrafts,
  resetVideoProductDraftQty,
  setVideoProductDraftQty,
  type VideoProductDraftMap,
  type VideoResumeContext,
} from '@/lib/video/video-session-store';
import type { AddToCartOutcome } from '@/components/video/VideoProductSheet';
import { saveSecureValue, getSecureValue, deleteSecureValue } from '@/lib/api/secure-storage';
import { generateIdempotencyKey } from '@/lib/utils';

const SESSION_KEY = 'smartshop_demo_session_v5';

export interface HomeFilterState {
  query: string;
  categoryId: string;
  minPrice: string;
  maxPrice: string;
  inStockOnly: boolean;
  sortBy: 'default' | 'price_asc' | 'price_desc';
  scrollY: number;
}

const DEFAULT_HOME_FILTER_STATE: HomeFilterState = {
  query: '',
  categoryId: 'all',
  minPrice: '',
  maxPrice: '',
  inStockOnly: false,
  sortBy: 'default',
  scrollY: 0,
};

interface ToastState {
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

interface AppStoreValue {
  // Auth
  profile: Profile | null;
  signInDemo: (displayName?: string) => Promise<void>;
  signOutDemo: () => Promise<void>;
  // Cart & Addresses & Orders
  cartItems: CartItem[];
  addToCart: (product: ProductCard, qty?: number) => AddToCartOutcome;
  setCartProductQty: (
    product: ProductCard,
    absoluteQty: number
  ) => { ok: boolean; cartItemId?: string; nextQty: number; reason?: string };
  updateCartQty: (cartItemId: string, qty: number) => void;
  removeCartItem: (cartItemId: string) => void;
  selectedCartItemIds: string[];
  setSelectedCartItemIds: (ids: string[]) => void;
  toggleSelectCartItem: (cartItemId: string) => void;
  selectAvailableItemsInShop: (shopId: string) => void;
  addresses: Address[];
  addAddress: (addr: Omit<Address, 'id'>) => void;
  updateAddress: (id: string, patch: Omit<Address, 'id'>) => void;
  removeAddress: (id: string) => void;
  checkoutOwnerScope: string;
  orders: OrderDetail[];
  placeSellerCheckout: (params: {
    shopId: string;
    selectedCartItemIds?: string[];
    addressId: string;
    paymentMethod: PaymentMethod;
    idempotencyKey?: string;
  }) => { ok: boolean; orderId?: string; error?: string };
  cancelOrder: (orderId: string) => void;
  // Video Session Resume & Per-Product Drafts (M01-M04; ref-backed resume avoids VirtualizedList churn)
  videoDraftQuantities: VideoProductDraftMap;
  setVideoDraftQty: (videoId: string, productId: string, qty: number) => void;
  resetVideoDraftQty: (videoId: string, productId: string) => void;
  getLastActiveVideoId: () => string | null;
  setLastActiveVideoId: (videoId: string | null) => void;
  getVideoResume: (videoId: string) => VideoResumeContext | null;
  getVideoResumeMap: () => Record<string, VideoResumeContext>;
  saveVideoResume: (ctx: VideoResumeContext) => void;
  // Home Search/Filter Context (T01) & Similar AI Context (T03)
  homeFilterState: HomeFilterState;
  updateHomeFilterState: (patch: Partial<HomeFilterState>) => void;
  resetHomeFilterState: () => void;
  aiContextProductId: string | null;
  aiContextFromVideoId: string | null;
  setAiContext: (productId: string | null, fromVideoId?: string | null) => void;
  clearCompareIds: () => void;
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
  // Seller Demo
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
  const [profile, setProfile] = useState<Profile | null>(DEMO_CUSTOMER_PROFILE);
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
  const [savedCompareIds, setSavedCompareIds] = useState<string[]>([]);
  const [selectedCartItemIds, setSelectedCartItemIdsState] = useState<string[]>([]);
  const [videoDraftQuantities, setVideoDraftQuantities] = useState<VideoProductDraftMap>({});
  const lastActiveVideoIdRef = useRef<string | null>(null);
  const videoResumeMapRef = useRef<Record<string, VideoResumeContext>>({});
  const [homeFilterState, setHomeFilterState] = useState<HomeFilterState>(DEFAULT_HOME_FILTER_STATE);
  const [aiContextProductId, setAiContextProductId] = useState<string | null>(null);
  const [aiContextFromVideoId, setAiContextFromVideoId] = useState<string | null>(null);

  const [sellerApplicationStatus, setSellerApplicationStatus] = useState<'none' | 'pending'>('none');
  const [sellerProducts, setSellerProducts] = useState<SellerProduct[]>(INITIAL_SELLER_PRODUCTS);
  const [sellerVideos, setSellerVideos] = useState<SellerVideo[]>(INITIAL_SELLER_VIDEOS);
  const [toast, setToast] = useState<ToastState | null>(null);
  const idSeqRef = useRef(100);
  const submittedKeysRef = useRef<Map<string, string>>(new Map());

  // Restore session marker from SecureStore on mount
  useEffect(() => {
    getSecureValue(SESSION_KEY).then((val) => {
      if (val === 'signed_out') {
        setProfile(null);
      }
    });
  }, []);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const signInDemo = useCallback(
    async (displayName?: string) => {
      await saveSecureValue(SESSION_KEY, 'demo_active');
      submittedKeysRef.current.clear();
      setSelectedCartItemIdsState([]);
      setVideoDraftQuantities({});
      videoResumeMapRef.current = {};
      lastActiveVideoIdRef.current = null;
      setProfile({
        ...DEMO_CUSTOMER_PROFILE,
        display_name: displayName?.trim() || DEMO_CUSTOMER_PROFILE.display_name,
      });
      showToast('Đã đăng nhập tài khoản Demo', 'success');
    },
    [showToast]
  );

  const signOutDemo = useCallback(async () => {
    await deleteSecureValue(SESSION_KEY);
    await saveSecureValue(SESSION_KEY, 'signed_out');
    submittedKeysRef.current.clear();
    setSelectedCartItemIdsState([]);
    setVideoDraftQuantities({});
    videoResumeMapRef.current = {};
    lastActiveVideoIdRef.current = null;
    setProfile(null);
    showToast('Đã đăng xuất', 'info');
  }, [showToast]);

  const cartItemsRef = useRef<CartItem[]>(cartItems);
  useEffect(() => {
    cartItemsRef.current = cartItems;
  }, [cartItems]);

  const addToCart = useCallback(
    (product: ProductCard, qty = 1): AddToCartOutcome => {
      if (!product.in_stock) {
        showToast('Sản phẩm tạm hết hàng', 'warning');
        return {
          ok: false,
          addedQty: 0,
          nextQty: 0,
          reason: 'OUT_OF_STOCK',
          message: 'Sản phẩm hiện tạm hết hàng.',
        };
      }
      const res = upsertCartItemList(cartItemsRef.current, product, qty, () => {
        idSeqRef.current += 1;
        return `ci-${Date.now()}-${idSeqRef.current}`;
      });
      if (!res.added) {
        const msg =
          res.reason === 'LIMIT_REACHED'
            ? `"${product.name}" đã đạt giới hạn tối đa 10 sản phẩm trong giỏ.`
            : 'Không thể thêm sản phẩm vào giỏ hàng.';
        showToast(msg, 'warning');
        return {
          ok: false,
          cartItemId: res.cartItemId,
          addedQty: 0,
          nextQty: res.nextQty,
          reason: res.reason,
          message: msg,
        };
      }
      cartItemsRef.current = res.items;
      setCartItems(res.items);
      showToast(
        res.addedQty < qty
          ? `Đã thêm ${res.addedQty} "${product.name}" (đạt trần 10 sản phẩm)`
          : `Đã thêm ${res.addedQty} "${product.name}" vào giỏ hàng`,
        'success'
      );
      return {
        ok: true,
        cartItemId: res.cartItemId,
        addedQty: res.addedQty,
        nextQty: res.nextQty,
      };
    },
    [showToast]
  );

  const setCartProductQty = useCallback(
    (product: ProductCard, absoluteQty: number) => {
      const res = setCartProductQuantityAbsolute(
        cartItemsRef.current,
        product,
        absoluteQty,
        () => {
          idSeqRef.current += 1;
          return `ci-${Date.now()}-${idSeqRef.current}`;
        }
      );
      if (!res.ok) {
        showToast('Sản phẩm tạm hết hàng', 'warning');
        return { ok: false, cartItemId: res.cartItemId, nextQty: res.nextQty, reason: res.reason };
      }
      cartItemsRef.current = res.items;
      setCartItems(res.items);
      if (res.nextQty <= 0 && res.cartItemId) {
        setSelectedCartItemIdsState((prev) => prev.filter((id) => id !== res.cartItemId));
      }
      return { ok: true, cartItemId: res.cartItemId, nextQty: res.nextQty, reason: res.reason };
    },
    [showToast]
  );

  const updateCartQty = useCallback((cartItemId: string, qty: number) => {
    const safeQty = clampCartQuantity(qty);
    if (safeQty <= 0) {
      const next = cartItemsRef.current.filter((i) => i.id !== cartItemId);
      cartItemsRef.current = next;
      setCartItems(next);
      setSelectedCartItemIdsState((prev) => prev.filter((id) => id !== cartItemId));
      return;
    }
    const next = cartItemsRef.current.map((i) =>
      i.id === cartItemId ? { ...i, quantity: safeQty } : i
    );
    cartItemsRef.current = next;
    setCartItems(next);
  }, []);

  const removeCartItem = useCallback((cartItemId: string) => {
    const next = cartItemsRef.current.filter((i) => i.id !== cartItemId);
    cartItemsRef.current = next;
    setCartItems(next);
    setSelectedCartItemIdsState((prev) => prev.filter((id) => id !== cartItemId));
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

  const checkoutOwnerScope = `demo:${profile?.id ?? 'guest'}`;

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

  const setSelectedCartItemIds = useCallback((ids: string[]) => {
    setSelectedCartItemIdsState(Array.from(new Set(ids.filter(Boolean))));
  }, []);

  const toggleSelectCartItem = useCallback(
    (cartItemId: string) => {
      const target = syncedCartItems.find((i) => i.id === cartItemId);
      if (!target) return;
      if (target.availability !== 'available' || !target.product?.in_stock) {
        showToast('Món này hiện hết hàng hoặc ngừng bán, không thể chọn thanh toán.', 'warning');
        return;
      }
      setSelectedCartItemIdsState((prev) => {
        if (prev.includes(cartItemId)) {
          return prev.filter((id) => id !== cartItemId);
        }
        const existingShopId = prev
          .map((id) => syncedCartItems.find((x) => x.id === id)?.shop_id)
          .find(Boolean);
        if (existingShopId && existingShopId !== target.shop_id) {
          showToast(
            'Đã chuyển phạm vi chọn sang cửa hàng mới (mỗi đơn thanh toán thuộc 1 Seller).',
            'info'
          );
          return [cartItemId];
        }
        return [...prev, cartItemId];
      });
    },
    [syncedCartItems, showToast]
  );

  const selectAvailableItemsInShop = useCallback(
    (shopId: string) => {
      const ids = syncedCartItems
        .filter((i) => i.shop_id === shopId && i.availability === 'available' && i.product?.in_stock)
        .map((i) => i.id);
      if (ids.length === 0) {
        showToast('Cửa hàng này hiện không có sản phẩm còn hàng để chọn.', 'warning');
        return;
      }
      setSelectedCartItemIdsState((prev) => {
        const allSelected = ids.every((id) => prev.includes(id)) && prev.length === ids.length;
        return allSelected ? [] : ids;
      });
    },
    [syncedCartItems, showToast]
  );

  const setVideoDraftQty = useCallback((videoId: string, productId: string, qty: number) => {
    setVideoDraftQuantities((prev) => setVideoProductDraftQty(prev, videoId, productId, qty));
  }, []);

  const resetVideoDraftQty = useCallback((videoId: string, productId: string) => {
    setVideoDraftQuantities((prev) => resetVideoProductDraftQty(prev, videoId, productId));
  }, []);

  const getLastActiveVideoId = useCallback(() => lastActiveVideoIdRef.current, []);

  const setLastActiveVideoId = useCallback((videoId: string | null) => {
    lastActiveVideoIdRef.current = videoId;
  }, []);

  const getVideoResume = useCallback(
    (videoId: string) => videoResumeMapRef.current[videoId] ?? null,
    []
  );

  const getVideoResumeMap = useCallback(() => videoResumeMapRef.current, []);

  const saveVideoResume = useCallback((ctx: VideoResumeContext) => {
    lastActiveVideoIdRef.current = ctx.videoId;
    videoResumeMapRef.current[ctx.videoId] = ctx;
  }, []);

  const updateHomeFilterState = useCallback((patch: Partial<HomeFilterState>) => {
    setHomeFilterState((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetHomeFilterState = useCallback(() => {
    setHomeFilterState(DEFAULT_HOME_FILTER_STATE);
  }, []);

  const setAiContext = useCallback((productId: string | null, fromVideoId?: string | null) => {
    setAiContextProductId(productId);
    setAiContextFromVideoId(fromVideoId ?? null);
  }, []);

  const clearCompareIds = useCallback(() => {
    setSavedCompareIds([]);
    showToast('Đã xóa toàn bộ danh sách so sánh', 'info');
  }, [showToast]);

  // Derive pruned video product drafts purely without setState-in-effect
  const effectiveVideoDraftQuantities = useMemo(() => {
    let current = videoDraftQuantities;
    for (const vid of catalogVideos) {
      const visibleIds = mergedCatalog.visibleProducts
        .filter((p) => vid.product_ids.includes(p.id))
        .map((p) => p.id);
      current = pruneVideoProductDrafts(current, vid.id, visibleIds);
    }
    return current;
  }, [videoDraftQuantities, catalogVideos, mergedCatalog.visibleProducts]);

  const placeSellerCheckout = useCallback(
    (params: {
      shopId: string;
      selectedCartItemIds?: string[];
      addressId: string;
      paymentMethod: PaymentMethod;
      idempotencyKey?: string;
    }) => {
      const key = params.idempotencyKey || generateIdempotencyKey();
      const addr = addresses.find((a) => a.id === params.addressId) ?? addresses[0];
      const result = executeSellerScopedCheckout({
        cartItems: syncedCartItems,
        shopId: params.shopId,
        selectedCartItemIds: params.selectedCartItemIds,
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
        cartItemsRef.current = result.nextCartItems;
        setCartItems(result.nextCartItems);
        const purchasedSet = new Set(params.selectedCartItemIds ?? []);
        setSelectedCartItemIdsState((prev) =>
          purchasedSet.size > 0
            ? prev.filter((id) => !purchasedSet.has(id))
            : prev.filter((id) => result.nextCartItems.some((c) => c.id === id))
        );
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
      showToast('Đã hủy đơn hàng (Demo)', 'info');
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
        val ? 'Đã bật cá nhân hóa theo video (Demo)' : 'Đã tắt cá nhân hóa và xóa tín hiệu xem',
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
      showToast('Đã cập nhật thông tin sản phẩm (Demo)', 'success');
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
        description: 'Bản nháp tạo từ Seller Mobile (Demo).',
        attributes: {},
        images: [],
      };
      setSellerProducts((prev) => [next, ...prev]);
      showToast('Đã tạo bản nháp sản phẩm (Demo)', 'success');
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
      showToast('Đã cập nhật trạng thái đơn hàng (Demo)', 'success');
    },
    [showToast]
  );

  const value = useMemo<AppStoreValue>(
    () => ({
      profile,
      signInDemo,
      signOutDemo,
      cartItems: syncedCartItems,
      addToCart,
      setCartProductQty,
      updateCartQty,
      removeCartItem,
      selectedCartItemIds,
      setSelectedCartItemIds,
      toggleSelectCartItem,
      selectAvailableItemsInShop,
      addresses,
      addAddress,
      updateAddress,
      removeAddress,
      checkoutOwnerScope,
      orders,
      placeSellerCheckout,
      cancelOrder,
      videoDraftQuantities: effectiveVideoDraftQuantities,
      setVideoDraftQty,
      resetVideoDraftQty,
      getLastActiveVideoId,
      setLastActiveVideoId,
      getVideoResume,
      getVideoResumeMap,
      saveVideoResume,
      homeFilterState,
      updateHomeFilterState,
      resetHomeFilterState,
      aiContextProductId,
      aiContextFromVideoId,
      setAiContext,
      clearCompareIds,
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
    }),
    [
      profile,
      signInDemo,
      signOutDemo,
      syncedCartItems,
      addToCart,
      setCartProductQty,
      updateCartQty,
      removeCartItem,
      selectedCartItemIds,
      setSelectedCartItemIds,
      toggleSelectCartItem,
      selectAvailableItemsInShop,
      addresses,
      addAddress,
      updateAddress,
      removeAddress,
      checkoutOwnerScope,
      orders,
      placeSellerCheckout,
      cancelOrder,
      effectiveVideoDraftQuantities,
      setVideoDraftQty,
      resetVideoDraftQty,
      getLastActiveVideoId,
      setLastActiveVideoId,
      getVideoResume,
      getVideoResumeMap,
      saveVideoResume,
      homeFilterState,
      updateHomeFilterState,
      resetHomeFilterState,
      aiContextProductId,
      aiContextFromVideoId,
      setAiContext,
      clearCompareIds,
      consentGranted,
      setConsentGranted,
      signals,
      recordSignal,
      clearSignals,
      preferredCategoryIds,
      togglePreferredCategory,
      budgetLimitVnd,
      mustHaveRequirements,
      toggleMustHaveReq,
      fairFeed,
      updateFairFeed,
      resetFairFeed,
      recommendations,
      savedCompareIds,
      toggleCompareProduct,
      mergedCatalog.visibleProducts,
      mergedCatalog.allProducts,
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
    ]
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppStoreProvider');
  return ctx;
}
