'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  Address,
  CartItem,
  OrderDetail,
  PaymentMethod,
  ProductCard,
} from '@/lib/types';
import {
  DEMO_MODE,
  MOCK_ADDRESSES,
  MOCK_CART,
  MOCK_CUSTOMER_PROFILE,
  MOCK_ORDER_DETAILS,
  MOCK_PRODUCT_CARDS,
} from '@/lib/mocks';
import {
  buildWebStorageKey,
  countWebCartUnits,
  deserializeWebDemoState,
  executeWebSelectedCheckout,
  serializeWebDemoState,
  setWebCartProductAbsoluteQty,
  updateWebCartItemQty,
  upsertWebCartItem,
  type WebCartMutationResult,
} from '@/lib/commerce-store';
import {
  getUserPreferences,
  setComparisonProductIds,
  subscribeRecommendationState,
} from '@/lib/recommendation-demo-engine';

interface WebCommerceContextValue {
  hydrated: boolean;
  mode: 'demo' | 'real';
  accountId: string;
  cartItems: CartItem[];
  totalCartQty: number;
  selectedCartItemIds: string[];
  setSelectedCartItemIds: (ids: string[]) => void;
  toggleSelectCartItem: (cartItemId: string) => { switchedShop: boolean; blocked: boolean };
  selectAvailableItemsInShop: (shopId: string) => void;
  addToCart: (product: ProductCard, qty?: number) => WebCartMutationResult;
  setCartProductQty: (product: ProductCard, absoluteQty: number) => WebCartMutationResult;
  updateCartQty: (cartItemId: string, nextQty: number) => void;
  removeCartItem: (cartItemId: string) => void;
  loadSampleDemoCart: () => void;
  addresses: Address[];
  addAddress: (addr: Omit<Address, 'id'>) => Address;
  orders: OrderDetail[];
  getOrderById: (id: string) => OrderDetail | undefined;
  placeSelectedCheckout: (params: {
    selectedCartItemIds: string[];
    addressId: string;
    paymentMethod: PaymentMethod;
    idempotencyKey: string;
  }) => { ok: boolean; orderId?: string; deduplicated?: boolean; error?: string };
  cancelOrder: (orderId: string) => boolean;
  videoDraftQuantities: Record<string, number>;
  getVideoDraftQty: (videoId: string, productId: string) => number;
  setVideoDraftQty: (videoId: string, productId: string, qty: number) => void;
  resetVideoDraftQty: (videoId: string, productId: string) => void;
  compareIds: string[];
  toggleCompareId: (productId: string) => { added: boolean; limitReached: boolean };
  setCompareIds: (ids: string[]) => void;
  clearCompareIds: () => void;
}

const WebCommerceContext = createContext<WebCommerceContextValue | null>(null);

const DEFAULT_ORDERS_LIST: OrderDetail[] = Object.values(MOCK_ORDER_DETAILS);

export function WebCommerceProvider({ children }: { children: React.ReactNode }) {
  const mode: 'demo' | 'real' = DEMO_MODE ? 'demo' : 'real';
  const accountId = DEMO_MODE ? MOCK_CUSTOMER_PROFILE.id : 'guest';
  const storageKey = buildWebStorageKey(mode, accountId);

  // Start deterministically with empty cart before client hydration (prevents SSR mismatch & fixture flash)
  const [hydrated, setHydrated] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [selectedCartItemIds, setSelectedCartItemIdsState] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<Address[]>(MOCK_ADDRESSES);
  const [orders, setOrders] = useState<OrderDetail[]>(DEFAULT_ORDERS_LIST);
  const [videoDraftQuantities, setVideoDraftQuantities] = useState<Record<string, number>>({});
  const [compareIds, setCompareIdsState] = useState<string[]>([]);

  const cartItemsRef = useRef<CartItem[]>(cartItems);
  const seqRef = useRef(100);
  const submittedKeysRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    cartItemsRef.current = cartItems;
  }, [cartItems]);

  // Client-only hydration from versioned localStorage (Demo mode)
  useEffect(() => {
    if (mode !== 'demo') {
      queueMicrotask(() => setHydrated(true));
      return;
    }
    try {
      const raw = window.localStorage.getItem(storageKey);
      const restored = deserializeWebDemoState({
        raw,
        catalog: MOCK_PRODUCT_CARDS,
        defaultOrders: DEFAULT_ORDERS_LIST,
        defaultAddress: MOCK_ADDRESSES[0],
      });
      cartItemsRef.current = restored.cartItems;
      queueMicrotask(() => {
        setCartItems(restored.cartItems);
        setOrders(restored.orders);
        setHydrated(true);
      });
    } catch {
      queueMicrotask(() => setHydrated(true));
    }
  }, [mode, storageKey]);

  // Persist Demo cart & Demo orders cleanly whenever hydrated state updates
  useEffect(() => {
    if (!hydrated || mode !== 'demo') return;
    try {
      window.localStorage.setItem(
        storageKey,
        serializeWebDemoState({ cartItems, orders })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [hydrated, mode, storageKey, cartItems, orders]);

  // Sync compare IDs with recommendation-demo-engine
  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      setCompareIdsState(prefs.savedComparisonIds);
    };
    sync();
    return subscribeRecommendationState(sync);
  }, []);

  const addToCart = useCallback((product: ProductCard, qty = 1): WebCartMutationResult => {
    const res = upsertWebCartItem(cartItemsRef.current, product, qty, () => {
      seqRef.current += 1;
      return `wci-${Date.now()}-${seqRef.current}`;
    });
    if (res.ok) {
      cartItemsRef.current = res.items;
      setCartItems(res.items);
    }
    return res;
  }, []);

  const setCartProductQty = useCallback(
    (product: ProductCard, absoluteQty: number): WebCartMutationResult => {
      const res = setWebCartProductAbsoluteQty(cartItemsRef.current, product, absoluteQty, () => {
        seqRef.current += 1;
        return `wci-${Date.now()}-${seqRef.current}`;
      });
      if (res.ok) {
        cartItemsRef.current = res.items;
        setCartItems(res.items);
        if (res.nextQty <= 0 && res.cartItemId) {
          setSelectedCartItemIdsState((prev) => prev.filter((id) => id !== res.cartItemId));
        }
      }
      return res;
    },
    []
  );

  const updateCartQty = useCallback((cartItemId: string, nextQty: number) => {
    const next = updateWebCartItemQty(cartItemsRef.current, cartItemId, nextQty);
    cartItemsRef.current = next;
    setCartItems(next);
    if (nextQty <= 0) {
      setSelectedCartItemIdsState((prev) => prev.filter((id) => id !== cartItemId));
    }
  }, []);

  const removeCartItem = useCallback((cartItemId: string) => {
    const next = cartItemsRef.current.filter((i) => i.id !== cartItemId);
    cartItemsRef.current = next;
    setCartItems(next);
    setSelectedCartItemIdsState((prev) => prev.filter((id) => id !== cartItemId));
  }, []);

  const loadSampleDemoCart = useCallback(() => {
    cartItemsRef.current = MOCK_CART.items;
    setCartItems(MOCK_CART.items);
    setSelectedCartItemIdsState([]);
  }, []);

  const setSelectedCartItemIds = useCallback((ids: string[]) => {
    setSelectedCartItemIdsState(Array.from(new Set(ids.filter(Boolean))));
  }, []);

  const toggleSelectCartItem = useCallback((cartItemId: string) => {
    const target = cartItemsRef.current.find((i) => i.id === cartItemId);
    if (!target || target.availability !== 'available' || !target.product?.in_stock) {
      return { switchedShop: false, blocked: true };
    }
    let switchedShop = false;
    setSelectedCartItemIdsState((prev) => {
      if (prev.includes(cartItemId)) {
        return prev.filter((id) => id !== cartItemId);
      }
      const existingShop = prev
        .map((id) => cartItemsRef.current.find((x) => x.id === id)?.shop_id)
        .find(Boolean);
      if (existingShop && existingShop !== target.shop_id) {
        switchedShop = true;
        return [cartItemId];
      }
      return [...prev, cartItemId];
    });
    return { switchedShop, blocked: false };
  }, []);

  const selectAvailableItemsInShop = useCallback((shopId: string) => {
    const ids = cartItemsRef.current
      .filter((i) => i.shop_id === shopId && i.availability === 'available' && i.product?.in_stock)
      .map((i) => i.id);
    if (ids.length === 0) return;
    setSelectedCartItemIdsState((prev) => {
      const allSelected = ids.every((id) => prev.includes(id)) && prev.length === ids.length;
      return allSelected ? [] : ids;
    });
  }, []);

  const addAddress = useCallback((addr: Omit<Address, 'id'>): Address => {
    seqRef.current += 1;
    const created: Address = { ...addr, id: `addr-w-${Date.now()}-${seqRef.current}` };
    setAddresses((prev) => [created, ...prev]);
    return created;
  }, []);

  const getOrderById = useCallback(
    (id: string) => orders.find((o) => o.id === id),
    [orders]
  );

  const placeSelectedCheckout = useCallback(
    (params: {
      selectedCartItemIds: string[];
      addressId: string;
      paymentMethod: PaymentMethod;
      idempotencyKey: string;
    }) => {
      const address = addresses.find((a) => a.id === params.addressId) ?? addresses[0];
      const res = executeWebSelectedCheckout({
        cartItems: cartItemsRef.current,
        selectedCartItemIds: params.selectedCartItemIds,
        address,
        paymentMethod: params.paymentMethod,
        idempotencyKey: params.idempotencyKey,
        submittedKeyMap: submittedKeysRef.current,
        orderIdFactory: () => {
          seqRef.current += 1;
          return `order-w-${Date.now().toString().slice(-5)}-${seqRef.current}`;
        },
      });
      if (!res.ok) {
        return { ok: false, error: res.error };
      }
      if (!res.deduplicated && res.newOrder) {
        setOrders((prev) => [res.newOrder!, ...prev]);
        cartItemsRef.current = res.nextCartItems;
        setCartItems(res.nextCartItems);
        const purchasedSet = new Set(res.purchasedItemIds ?? []);
        setSelectedCartItemIdsState((prev) => prev.filter((id) => !purchasedSet.has(id)));
      }
      return { ok: true, orderId: res.orderId, deduplicated: res.deduplicated };
    },
    [addresses]
  );

  const cancelOrder = useCallback((orderId: string) => {
    let changed = false;
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === orderId && o.status === 'pending') {
          changed = true;
          return { ...o, status: 'cancelled' };
        }
        return o;
      })
    );
    return changed;
  }, []);

  const getVideoDraftQty = useCallback(
    (videoId: string, productId: string) => {
      const raw = videoDraftQuantities[`${videoId}::${productId}`];
      return typeof raw === 'number' && raw >= 1 ? raw : 1;
    },
    [videoDraftQuantities]
  );

  const setVideoDraftQty = useCallback((videoId: string, productId: string, qty: number) => {
    const safe = Math.max(1, Math.min(10, Math.floor(qty)));
    setVideoDraftQuantities((prev) => ({
      ...prev,
      [`${videoId}::${productId}`]: safe,
    }));
  }, []);

  const resetVideoDraftQty = useCallback((videoId: string, productId: string) => {
    const key = `${videoId}::${productId}`;
    setVideoDraftQuantities((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const setCompareIds = useCallback((ids: string[]) => {
    const clean = Array.from(new Set(ids)).slice(0, 4);
    setCompareIdsState(clean);
    setComparisonProductIds(clean);
  }, []);

  const toggleCompareId = useCallback(
    (productId: string) => {
      if (compareIds.includes(productId)) {
        const next = compareIds.filter((id) => id !== productId);
        setCompareIds(next);
        return { added: false, limitReached: false };
      }
      if (compareIds.length >= 4) {
        return { added: false, limitReached: true };
      }
      setCompareIds([...compareIds, productId]);
      return { added: true, limitReached: false };
    },
    [compareIds, setCompareIds]
  );

  const clearCompareIds = useCallback(() => {
    setCompareIds([]);
  }, [setCompareIds]);

  const totalCartQty = useMemo(() => countWebCartUnits(cartItems), [cartItems]);

  const value = useMemo<WebCommerceContextValue>(
    () => ({
      hydrated,
      mode,
      accountId,
      cartItems,
      totalCartQty,
      selectedCartItemIds,
      setSelectedCartItemIds,
      toggleSelectCartItem,
      selectAvailableItemsInShop,
      addToCart,
      setCartProductQty,
      updateCartQty,
      removeCartItem,
      loadSampleDemoCart,
      addresses,
      addAddress,
      orders,
      getOrderById,
      placeSelectedCheckout,
      cancelOrder,
      videoDraftQuantities,
      getVideoDraftQty,
      setVideoDraftQty,
      resetVideoDraftQty,
      compareIds,
      toggleCompareId,
      setCompareIds,
      clearCompareIds,
    }),
    [
      hydrated,
      mode,
      accountId,
      cartItems,
      totalCartQty,
      selectedCartItemIds,
      setSelectedCartItemIds,
      toggleSelectCartItem,
      selectAvailableItemsInShop,
      addToCart,
      setCartProductQty,
      updateCartQty,
      removeCartItem,
      loadSampleDemoCart,
      addresses,
      addAddress,
      orders,
      getOrderById,
      placeSelectedCheckout,
      cancelOrder,
      videoDraftQuantities,
      getVideoDraftQty,
      setVideoDraftQty,
      resetVideoDraftQty,
      compareIds,
      toggleCompareId,
      setCompareIds,
      clearCompareIds,
    ]
  );

  return (
    <WebCommerceContext.Provider value={value}>
      {children}
    </WebCommerceContext.Provider>
  );
}

export function useWebCommerce(): WebCommerceContextValue {
  const ctx = useContext(WebCommerceContext);
  if (!ctx) {
    throw new Error('useWebCommerce must be used inside WebCommerceProvider');
  }
  return ctx;
}
