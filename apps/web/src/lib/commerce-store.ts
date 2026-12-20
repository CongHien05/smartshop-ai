// ============================================================
// WEB UNIFIED COMMERCE STORE LOGIC (Pure, Unit-Testable)
// Shared source of truth across Header, Product, Video, Cart,
// Checkout, Orders, Budget Guardian & Compare (W01-W03, C01-C06)
// ============================================================

import type {
  Address,
  CartItem,
  OrderDetail,
  PaymentMethod,
  ProductCard,
} from './types';

export const WEB_DEMO_STORAGE_VERSION = 2;
export const WEB_DEMO_MAX_CART_QTY = 10;

export function buildWebStorageKey(
  mode: 'demo' | 'real',
  accountId: string | null | undefined
): string {
  const safeId = (accountId?.trim() || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `smartshop_web_${mode}_v${WEB_DEMO_STORAGE_VERSION}_${safeId}`;
}

export function parseVndInteger(amount: string | number | null | undefined): number {
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) return 0;
    return Math.max(0, Math.round(amount));
  }
  if (typeof amount !== 'string') return 0;
  const cleaned = amount.replace(/[^\d-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

export function clampWebCartQuantity(qty: number, maxQty = WEB_DEMO_MAX_CART_QTY): number {
  if (!Number.isFinite(qty)) return 1;
  return Math.max(0, Math.min(maxQty, Math.floor(qty)));
}

export interface WebCartMutationResult {
  items: CartItem[];
  ok: boolean;
  addedQty: number;
  nextQty: number;
  cartItemId?: string;
  reason?: 'OUT_OF_STOCK' | 'LIMIT_REACHED' | 'REMOVED';
}

export function upsertWebCartItem(
  items: CartItem[],
  product: ProductCard,
  qty: number,
  nextIdFactory: () => string,
  maxQty = WEB_DEMO_MAX_CART_QTY
): WebCartMutationResult {
  if (!product.in_stock) {
    return { items, ok: false, addedQty: 0, nextQty: 0, reason: 'OUT_OF_STOCK' };
  }
  const safeDelta = Math.max(1, clampWebCartQuantity(qty, maxQty));
  const existing = items.find((i) => i.product_id === product.id);
  if (existing) {
    const nextQty = clampWebCartQuantity(existing.quantity + safeDelta, maxQty);
    const addedQty = nextQty - existing.quantity;
    if (addedQty <= 0) {
      return {
        items,
        ok: false,
        addedQty: 0,
        nextQty: existing.quantity,
        cartItemId: existing.id,
        reason: 'LIMIT_REACHED',
      };
    }
    return {
      ok: true,
      addedQty,
      nextQty,
      cartItemId: existing.id,
      items: items.map((i) =>
        i.product_id === product.id
          ? { ...i, quantity: nextQty, availability: 'available', product }
          : i
      ),
    };
  }
  const newId = nextIdFactory();
  return {
    ok: true,
    addedQty: safeDelta,
    nextQty: safeDelta,
    cartItemId: newId,
    items: [
      ...items,
      {
        id: newId,
        product_id: product.id,
        shop_id: product.shop_id,
        quantity: safeDelta,
        availability: 'available',
        product,
      },
    ],
  };
}

export function setWebCartProductAbsoluteQty(
  items: CartItem[],
  product: ProductCard,
  absoluteQty: number,
  nextIdFactory: () => string,
  maxQty = WEB_DEMO_MAX_CART_QTY
): WebCartMutationResult {
  const safeQty = clampWebCartQuantity(absoluteQty, maxQty);
  const existing = items.find((i) => i.product_id === product.id);
  if (safeQty <= 0) {
    return {
      ok: true,
      addedQty: 0,
      nextQty: 0,
      cartItemId: existing?.id,
      reason: 'REMOVED',
      items: items.filter((i) => i.product_id !== product.id),
    };
  }
  if (!product.in_stock) {
    return {
      items,
      ok: false,
      addedQty: 0,
      nextQty: existing?.quantity ?? 0,
      cartItemId: existing?.id,
      reason: 'OUT_OF_STOCK',
    };
  }
  if (existing) {
    return {
      ok: true,
      addedQty: Math.max(0, safeQty - existing.quantity),
      nextQty: safeQty,
      cartItemId: existing.id,
      items: items.map((i) =>
        i.product_id === product.id
          ? { ...i, quantity: safeQty, availability: 'available', product }
          : i
      ),
    };
  }
  const newId = nextIdFactory();
  return {
    ok: true,
    addedQty: safeQty,
    nextQty: safeQty,
    cartItemId: newId,
    items: [
      ...items,
      {
        id: newId,
        product_id: product.id,
        shop_id: product.shop_id,
        quantity: safeQty,
        availability: 'available',
        product,
      },
    ],
  };
}

export function updateWebCartItemQty(
  items: CartItem[],
  cartItemId: string,
  nextQty: number,
  maxQty = WEB_DEMO_MAX_CART_QTY
): CartItem[] {
  const safe = clampWebCartQuantity(nextQty, maxQty);
  if (safe <= 0) {
    return items.filter((i) => i.id !== cartItemId);
  }
  return items.map((i) => (i.id === cartItemId ? { ...i, quantity: safe } : i));
}

export function countWebCartUnits(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + Math.max(0, Math.floor(i.quantity)), 0);
}

export interface WebCheckoutSelectionAnalysis {
  ok: boolean;
  reason?: 'EMPTY_SELECTION' | 'MISSING_ITEMS' | 'UNAVAILABLE_ITEMS' | 'MULTIPLE_SELLERS';
  errorMessage?: string;
  shopId: string | null;
  validItems: CartItem[];
  invalidItems: CartItem[];
  missingIds: string[];
  totalVnd: number;
  totalAmountString: string;
}

export function resolveWebCheckoutSelection(
  cartItems: CartItem[],
  selectedCartItemIds: string[]
): WebCheckoutSelectionAnalysis {
  const uniqueIds = Array.from(new Set(selectedCartItemIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return {
      ok: false,
      reason: 'EMPTY_SELECTION',
      errorMessage: 'Chưa chọn sản phẩm nào để thanh toán. Vui lòng quay lại giỏ hàng chọn món.',
      shopId: null,
      validItems: [],
      invalidItems: [],
      missingIds: [],
      totalVnd: 0,
      totalAmountString: '0',
    };
  }

  const byId = new Map(cartItems.map((i) => [i.id, i]));
  const missingIds: string[] = [];
  const found: CartItem[] = [];
  for (const id of uniqueIds) {
    const row = byId.get(id);
    if (!row) missingIds.push(id);
    else found.push(row);
  }

  if (missingIds.length > 0 || found.length === 0) {
    return {
      ok: false,
      reason: 'MISSING_ITEMS',
      errorMessage: 'Một số sản phẩm đã chọn không còn tồn tại trong giỏ hàng. Vui lòng chọn lại.',
      shopId: found[0]?.shop_id ?? null,
      validItems: [],
      invalidItems: [],
      missingIds,
      totalVnd: 0,
      totalAmountString: '0',
    };
  }

  const invalidItems = found.filter(
    (i) => i.availability !== 'available' || !i.product || !i.product.in_stock
  );
  const validItems = found.filter(
    (i) => i.availability === 'available' && Boolean(i.product) && Boolean(i.product?.in_stock)
  );

  if (invalidItems.length > 0) {
    const names = invalidItems.map((i) => i.product?.name ?? i.product_id).join(', ');
    return {
      ok: false,
      reason: 'UNAVAILABLE_ITEMS',
      errorMessage: `Sản phẩm đã chọn hiện hết hàng hoặc ngừng bán: ${names}. Vui lòng bỏ chọn trước khi thanh toán.`,
      shopId: found[0].shop_id,
      validItems,
      invalidItems,
      missingIds: [],
      totalVnd: 0,
      totalAmountString: '0',
    };
  }

  const shopIds = Array.from(new Set(validItems.map((i) => i.shop_id)));
  if (shopIds.length > 1) {
    return {
      ok: false,
      reason: 'MULTIPLE_SELLERS',
      errorMessage: `Bạn đang chọn sản phẩm từ ${shopIds.length} cửa hàng. Mỗi đơn thanh toán chỉ thuộc 1 Seller.`,
      shopId: null,
      validItems,
      invalidItems: [],
      missingIds: [],
      totalVnd: 0,
      totalAmountString: '0',
    };
  }

  const totalVnd = validItems.reduce(
    (sum, i) => sum + parseVndInteger(i.product?.price_amount) * i.quantity,
    0
  );

  return {
    ok: true,
    shopId: shopIds[0],
    validItems,
    invalidItems: [],
    missingIds: [],
    totalVnd,
    totalAmountString: String(totalVnd),
  };
}

export function executeWebSelectedCheckout(params: {
  cartItems: CartItem[];
  selectedCartItemIds: string[];
  address: Address | undefined;
  paymentMethod: PaymentMethod;
  idempotencyKey: string;
  submittedKeyMap: Map<string, string>;
  orderIdFactory: () => string;
  nowIsoFactory?: () => string;
}): {
  ok: boolean;
  deduplicated?: boolean;
  orderId?: string;
  newOrder?: OrderDetail;
  nextCartItems: CartItem[];
  purchasedItemIds?: string[];
  error?: string;
} {
  const existingOrderId = params.submittedKeyMap.get(params.idempotencyKey);
  if (existingOrderId) {
    return {
      ok: true,
      deduplicated: true,
      orderId: existingOrderId,
      nextCartItems: params.cartItems,
    };
  }

  if (!params.address) {
    return {
      ok: false,
      error: 'Vui lòng chọn địa chỉ giao hàng trước khi xác nhận đặt đơn.',
      nextCartItems: params.cartItems,
    };
  }

  const analysis = resolveWebCheckoutSelection(params.cartItems, params.selectedCartItemIds);
  if (!analysis.ok || !analysis.shopId) {
    return {
      ok: false,
      error: analysis.errorMessage ?? 'Danh sách sản phẩm thanh toán không hợp lệ.',
      nextCartItems: params.cartItems,
    };
  }

  const orderId = params.orderIdFactory();
  const purchasedIds = analysis.validItems.map((i) => i.id);
  const purchasedSet = new Set(purchasedIds);

  const newOrder: OrderDetail = {
    id: orderId,
    shop_id: analysis.shopId,
    status: 'pending',
    payment_method: params.paymentMethod,
    total_amount: analysis.totalAmountString,
    currency: 'VND',
    created_at: params.nowIsoFactory ? params.nowIsoFactory() : new Date().toISOString(),
    items: analysis.validItems.map((i) => ({
      product_id: i.product_id,
      product_name: i.product!.name,
      unit_price: i.product!.price_amount,
      quantity: i.quantity,
    })),
    shipping: {
      recipient_name: params.address.recipient_name,
      recipient_phone: params.address.recipient_phone,
      address_text: params.address.address_text,
    },
  };

  params.submittedKeyMap.set(params.idempotencyKey, orderId);

  // Remove ONLY confirmed purchased cart_item_ids; preserve unselected same-seller & other-seller items!
  const nextCartItems = params.cartItems.filter((i) => !purchasedSet.has(i.id));

  return {
    ok: true,
    deduplicated: false,
    orderId,
    newOrder,
    nextCartItems,
    purchasedItemIds: purchasedIds,
  };
}

export interface PersistedWebDemoPayload {
  version: number;
  cartLines: Array<{
    id: string;
    product_id: string;
    shop_id: string;
    quantity: number;
    availability: CartItem['availability'];
  }>;
  orders: Array<{
    id: string;
    shop_id: string;
    status: OrderDetail['status'];
    payment_method: PaymentMethod;
    total_amount: string;
    currency: string;
    created_at: string;
    items: OrderDetail['items'];
    demoShippingLabel: string;
  }>;
}

/**
 * Serializes ONLY non-sensitive Demo cart lines & Demo order snapshots (never stores PII/tokens).
 */
export function serializeWebDemoState(params: {
  cartItems: CartItem[];
  orders: OrderDetail[];
}): string {
  const payload: PersistedWebDemoPayload = {
    version: WEB_DEMO_STORAGE_VERSION,
    cartLines: params.cartItems.map((i) => ({
      id: i.id,
      product_id: i.product_id,
      shop_id: i.shop_id,
      quantity: i.quantity,
      availability: i.availability,
    })),
    orders: params.orders.map((o) => ({
      id: o.id,
      shop_id: o.shop_id,
      status: o.status,
      payment_method: o.payment_method,
      total_amount: o.total_amount,
      currency: o.currency,
      created_at: o.created_at,
      items: o.items,
      demoShippingLabel: o.shipping.recipient_name || 'Khách hàng Demo',
    })),
  };
  return JSON.stringify(payload);
}

/**
 * Safely hydrates persisted Demo cart & orders from localStorage.
 * Recovers cleanly from corrupted JSON or outdated schema version without crashing.
 */
export function deserializeWebDemoState(params: {
  raw: string | null;
  catalog: ProductCard[];
  defaultOrders: OrderDetail[];
  defaultAddress: Address;
}): {
  cartItems: CartItem[];
  orders: OrderDetail[];
  recoveredFromCorruption: boolean;
} {
  if (!params.raw) {
    return {
      cartItems: [],
      orders: params.defaultOrders,
      recoveredFromCorruption: false,
    };
  }
  try {
    const parsed = JSON.parse(params.raw) as Partial<PersistedWebDemoPayload>;
    if (!parsed || parsed.version !== WEB_DEMO_STORAGE_VERSION || !Array.isArray(parsed.cartLines)) {
      return {
        cartItems: [],
        orders: params.defaultOrders,
        recoveredFromCorruption: true,
      };
    }

    const byProductId = new Map(params.catalog.map((p) => [p.id, p]));
    const cartItems: CartItem[] = [];
    for (const line of parsed.cartLines) {
      if (!line || typeof line.id !== 'string' || typeof line.product_id !== 'string') continue;
      const qty = clampWebCartQuantity(Number(line.quantity));
      if (qty <= 0) continue;
      const product = byProductId.get(line.product_id) ?? null;
      const availability: CartItem['availability'] = !product
        ? 'unavailable'
        : product.in_stock
        ? 'available'
        : 'out_of_stock';
      cartItems.push({
        id: line.id,
        product_id: line.product_id,
        shop_id: product?.shop_id ?? String(line.shop_id ?? ''),
        quantity: qty,
        availability,
        product,
      });
    }

    const orders: OrderDetail[] = [];
    if (Array.isArray(parsed.orders)) {
      for (const o of parsed.orders) {
        if (!o || typeof o.id !== 'string' || !Array.isArray(o.items)) continue;
        orders.push({
          id: o.id,
          shop_id: String(o.shop_id ?? ''),
          status: o.status,
          payment_method: o.payment_method,
          total_amount: String(parseVndInteger(o.total_amount)),
          currency: o.currency || 'VND',
          created_at: o.created_at,
          items: o.items,
          shipping: {
            recipient_name: o.demoShippingLabel || params.defaultAddress.recipient_name,
            recipient_phone: params.defaultAddress.recipient_phone,
            address_text: params.defaultAddress.address_text,
          },
        });
      }
    }

    // Ensure baseline seeded orders remain accessible alongside user-created orders
    const seenIds = new Set(orders.map((o) => o.id));
    for (const def of params.defaultOrders) {
      if (!seenIds.has(def.id)) {
        orders.push(def);
      }
    }

    return {
      cartItems,
      orders,
      recoveredFromCorruption: false,
    };
  } catch {
    return {
      cartItems: [],
      orders: params.defaultOrders,
      recoveredFromCorruption: true,
    };
  }
}

/**
 * Pure W03 keyboard hotkey guard for Web Video Player & Video Feed.
 * Prevents Space/Enter/Arrow hotkeys from hijacking interactive controls or active dialogs.
 */
export function shouldIgnoreVideoHotkeyTarget(
  target: {
    tagName?: string;
    isContentEditable?: boolean;
    closest?: (selector: string) => unknown;
  } | null,
  isModalOrSheetOpen: boolean
): boolean {
  if (isModalOrSheetOpen) return true;
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName ?? '').toUpperCase();
  if (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    tag === 'A'
  ) {
    return true;
  }
  if (typeof target.closest === 'function') {
    if (
      target.closest(
        'button, a[href], input, textarea, select, [role="button"], [role="dialog"], [contenteditable="true"]'
      )
    ) {
      return true;
    }
  }
  return false;
}
