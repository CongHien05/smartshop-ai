// ============================================================
// PURE COMMERCE CART, ITEM-LEVEL SELECTION & CHECKOUT LOGIC
// Enforces C01-C06 invariants:
// - Select & checkout exact cart_item_ids (single Seller per order)
// - Remove ONLY confirmed cart_item_ids on success (keep unselected same-seller items)
// - Distinguish Add N vs Set N, report LIMIT_REACHED honestly without false toast
// - Integer VND arithmetic throughout
// ============================================================

import type { Address, CartItem, OrderDetail, PaymentMethod, ProductCard } from '../types';

export const DEMO_MAX_CART_QTY = 10;

export interface SellerCartGroup {
  shopId: string;
  items: CartItem[];
  totalQuantity: number;
  subtotalVnd: number;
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

export function clampCartQuantity(qty: number, maxQty = DEMO_MAX_CART_QTY): number {
  if (!Number.isFinite(qty)) return 1;
  return Math.max(0, Math.min(maxQty, Math.floor(qty)));
}

export function upsertCartItemList(
  items: CartItem[],
  product: ProductCard,
  qty: number,
  nextIdFactory: () => string,
  maxQty = DEMO_MAX_CART_QTY
): {
  items: CartItem[];
  added: boolean;
  addedQty: number;
  nextQty: number;
  cartItemId?: string;
  reason?: 'OUT_OF_STOCK' | 'LIMIT_REACHED';
} {
  if (!product.in_stock) {
    return { items, added: false, addedQty: 0, nextQty: 0, reason: 'OUT_OF_STOCK' };
  }
  const safeDelta = Math.max(1, clampCartQuantity(qty, maxQty));
  const existing = items.find((i) => i.product_id === product.id);
  if (existing) {
    const nextQty = clampCartQuantity(existing.quantity + safeDelta, maxQty);
    const addedQty = nextQty - existing.quantity;
    if (addedQty <= 0) {
      return {
        items,
        added: false,
        addedQty: 0,
        nextQty: existing.quantity,
        cartItemId: existing.id,
        reason: 'LIMIT_REACHED',
      };
    }
    return {
      added: true,
      addedQty,
      nextQty,
      cartItemId: existing.id,
      items: items.map((i) =>
        i.product_id === product.id ? { ...i, quantity: nextQty, availability: 'available', product } : i
      ),
    };
  }

  const newId = nextIdFactory();
  return {
    added: true,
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

/**
 * Sets an exact absolute quantity for a product ("Set N" — 0 removes the line).
 * Used by Buy Now explicit quantity replacement and cart steppers.
 */
export function setCartProductQuantityAbsolute(
  items: CartItem[],
  product: ProductCard,
  absoluteQty: number,
  nextIdFactory: () => string,
  maxQty = DEMO_MAX_CART_QTY
): {
  items: CartItem[];
  ok: boolean;
  cartItemId?: string;
  nextQty: number;
  reason?: 'OUT_OF_STOCK' | 'REMOVED';
} {
  const safeQty = clampCartQuantity(absoluteQty, maxQty);
  const existing = items.find((i) => i.product_id === product.id);
  if (safeQty <= 0) {
    return {
      ok: true,
      nextQty: 0,
      cartItemId: existing?.id,
      reason: 'REMOVED',
      items: items.filter((i) => i.product_id !== product.id),
    };
  }
  if (!product.in_stock) {
    return { items, ok: false, nextQty: existing?.quantity ?? 0, cartItemId: existing?.id, reason: 'OUT_OF_STOCK' };
  }
  if (existing) {
    return {
      ok: true,
      nextQty: safeQty,
      cartItemId: existing.id,
      items: items.map((i) =>
        i.product_id === product.id ? { ...i, quantity: safeQty, availability: 'available', product } : i
      ),
    };
  }
  const newId = nextIdFactory();
  return {
    ok: true,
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

export function groupCartItemsBySeller(items: CartItem[]): SellerCartGroup[] {
  const map = new Map<string, CartItem[]>();
  for (const item of items) {
    const list = map.get(item.shop_id) ?? [];
    list.push(item);
    map.set(item.shop_id, list);
  }
  return Array.from(map.entries()).map(([shopId, groupItems]) => {
    let subtotalVnd = 0;
    let totalQuantity = 0;
    for (const item of groupItems) {
      totalQuantity += item.quantity;
      if (item.product) {
        subtotalVnd += parseVndInteger(item.product.price_amount) * item.quantity;
      }
    }
    return {
      shopId,
      items: groupItems,
      totalQuantity,
      subtotalVnd,
    };
  });
}

export function calculateCartSummary(items: CartItem[], budgetLimitVnd: number | null): {
  totalQuantity: number;
  totalAmountVnd: number;
  sellerCount: number;
  overBudget: boolean;
  remainingBudgetVnd: number | null;
} {
  const groups = groupCartItemsBySeller(items);
  const totalAmountVnd = groups.reduce((s, g) => s + g.subtotalVnd, 0);
  const totalQuantity = groups.reduce((s, g) => s + g.totalQuantity, 0);
  const overBudget = budgetLimitVnd !== null && totalAmountVnd > budgetLimitVnd;
  const remainingBudgetVnd =
    budgetLimitVnd !== null ? Math.max(0, budgetLimitVnd - totalAmountVnd) : null;

  return {
    totalQuantity,
    totalAmountVnd,
    sellerCount: groups.length,
    overBudget,
    remainingBudgetVnd,
  };
}

export interface CheckoutSelectionAnalysis {
  ok: boolean;
  reason?: 'EMPTY_SELECTION' | 'MISSING_ITEMS' | 'MULTIPLE_SELLERS' | 'UNAVAILABLE_ITEMS';
  errorMessage?: string;
  shopId: string | null;
  validItems: CartItem[];
  invalidItems: CartItem[];
  missingIds: string[];
  totalVnd: number;
  totalAmountString: string;
}

/**
 * Strictly validates an explicit list of `cart_item_ids`.
 * Never silently drops invalid/out-of-stock selected rows and never pulls unselected rows.
 */
export function resolveCheckoutSelection(params: {
  cartItems: CartItem[];
  selectedCartItemIds: string[];
}): CheckoutSelectionAnalysis {
  const uniqueIds = Array.from(new Set(params.selectedCartItemIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return {
      ok: false,
      reason: 'EMPTY_SELECTION',
      errorMessage: 'Chưa có sản phẩm nào được chọn để thanh toán. Vui lòng quay lại giỏ hàng chọn món.',
      shopId: null,
      validItems: [],
      invalidItems: [],
      missingIds: [],
      totalVnd: 0,
      totalAmountString: '0',
    };
  }

  const byId = new Map(params.cartItems.map((i) => [i.id, i]));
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
      errorMessage: 'Một số dòng sản phẩm đã chọn không còn tồn tại trong giỏ hàng. Vui lòng chọn lại.',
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
      errorMessage: `Sản phẩm đã chọn hiện hết hàng hoặc ngừng bán: ${names}. Vui lòng bỏ chọn hoặc xóa khỏi giỏ trước khi đặt.`,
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
      errorMessage: 'Mỗi lần thanh toán chỉ được chọn sản phẩm thuộc cùng một cửa hàng (1 Seller / 1 Đơn).',
      shopId: null,
      validItems,
      invalidItems: [],
      missingIds: [],
      totalVnd: 0,
      totalAmountString: '0',
    };
  }

  const totalVnd = validItems.reduce(
    (sum, i) => sum + parseVndInteger(i.product!.price_amount) * i.quantity,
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

/**
 * Executes checkout strictly for `selectedCartItemIds` (C01 invariant):
 * - Validates all selected items belong to 1 Seller and are in stock
 * - Removes ONLY those confirmed `cart_item_ids` on success (keeps unselected same-shop & other-shop items!)
 */
export function executeSelectedCheckout(params: {
  cartItems: CartItem[];
  selectedCartItemIds: string[];
  address: Address | undefined;
  paymentMethod: PaymentMethod;
  idempotencyKey: string;
  submittedKeyMap: Map<string, string>;
  orderIdFactory: () => string;
  nowIso?: string;
}):
  | {
      ok: true;
      orderId: string;
      deduplicated: boolean;
      newOrder?: OrderDetail;
      nextCartItems: CartItem[];
    }
  | { ok: false; error: string } {
  const existingOrderId = params.submittedKeyMap.get(params.idempotencyKey);
  if (existingOrderId) {
    return {
      ok: true,
      orderId: existingOrderId,
      deduplicated: true,
      nextCartItems: params.cartItems,
    };
  }

  const selection = resolveCheckoutSelection({
    cartItems: params.cartItems,
    selectedCartItemIds: params.selectedCartItemIds,
  });

  if (!selection.ok || !selection.shopId) {
    return {
      ok: false,
      error: selection.errorMessage ?? 'Lựa chọn thanh toán không hợp lệ.',
    };
  }

  if (!params.address) {
    return { ok: false, error: 'Vui lòng chọn địa chỉ giao hàng.' };
  }

  const orderId = params.orderIdFactory();
  const newOrder: OrderDetail = {
    id: orderId,
    shop_id: selection.shopId,
    status: 'pending',
    payment_method: params.paymentMethod,
    total_amount: selection.totalAmountString,
    currency: 'VND',
    created_at: params.nowIso ?? new Date().toISOString(),
    items: selection.validItems.map((i) => ({
      product_id: i.product_id,
      product_name: i.product!.name,
      unit_price: String(parseVndInteger(i.product!.price_amount)),
      quantity: i.quantity,
    })),
    shipping: {
      recipient_name: params.address.recipient_name,
      recipient_phone: params.address.recipient_phone,
      address_text: params.address.address_text,
    },
  };

  params.submittedKeyMap.set(params.idempotencyKey, orderId);

  const purchasedIdSet = new Set(selection.validItems.map((i) => i.id));
  return {
    ok: true,
    orderId,
    deduplicated: false,
    newOrder,
    // Enforce C01 invariant: remove ONLY confirmed cart_item_ids (preserve unselected same-shop & other-shop lines!)
    nextCartItems: params.cartItems.filter((i) => !purchasedIdSet.has(i.id)),
  };
}

/**
 * Backward-compatible wrapper:
 * - If `selectedCartItemIds` is explicitly passed (including `[]`), strictly enforces ONLY those IDs
 *   and rejects empty `[]` or cross-shop IDs (never falls back to buying all items of `shopId`).
 * - Only legacy callers omitting `selectedCartItemIds` (`undefined`) check out all items of `shopId`.
 */
export function executeSellerScopedCheckout(params: {
  cartItems: CartItem[];
  shopId: string;
  selectedCartItemIds?: string[];
  address: Address | undefined;
  paymentMethod: PaymentMethod;
  idempotencyKey: string;
  submittedKeyMap: Map<string, string>;
  orderIdFactory: () => string;
  nowIso?: string;
}):
  | {
      ok: true;
      orderId: string;
      deduplicated: boolean;
      newOrder?: OrderDetail;
      nextCartItems: CartItem[];
    }
  | { ok: false; error: string } {
  if (params.selectedCartItemIds !== undefined) {
    if (params.selectedCartItemIds.length === 0) {
      return { ok: false, error: 'Chưa chọn sản phẩm nào để thanh toán.' };
    }
    const mismatchedShop = params.selectedCartItemIds.some((id) => {
      const found = params.cartItems.find((i) => i.id === id);
      return found != null && found.shop_id !== params.shopId;
    });
    if (mismatchedShop) {
      return {
        ok: false,
        error: 'Mỗi lần thanh toán chỉ được chọn sản phẩm thuộc cùng một cửa hàng (1 Seller / 1 Đơn).',
      };
    }
  }

  const targetIds =
    params.selectedCartItemIds !== undefined
      ? params.selectedCartItemIds
      : params.cartItems.filter((i) => i.shop_id === params.shopId).map((i) => i.id);

  return executeSelectedCheckout({
    cartItems: params.cartItems,
    selectedCartItemIds: targetIds,
    address: params.address,
    paymentMethod: params.paymentMethod,
    idempotencyKey: params.idempotencyKey,
    submittedKeyMap: params.submittedKeyMap,
    orderIdFactory: params.orderIdFactory,
    nowIso: params.nowIso,
  });
}
