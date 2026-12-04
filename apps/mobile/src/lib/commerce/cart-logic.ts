// ============================================================
// PURE COMMERCE CART, SELLER-SCOPED CHECKOUT & IDEMPOTENCY LOGIC
// Separates business invariants from React context for strict QA tests
// ============================================================

import type { Address, CartItem, OrderDetail, PaymentMethod, ProductCard } from '../types';

export interface SellerCartGroup {
  shopId: string;
  items: CartItem[];
  totalQuantity: number;
  subtotalVnd: number;
}

export function clampCartQuantity(qty: number): number {
  if (!Number.isFinite(qty)) return 1;
  return Math.max(0, Math.min(10, Math.floor(qty)));
}

export function upsertCartItemList(
  items: CartItem[],
  product: ProductCard,
  qty: number,
  nextIdFactory: () => string
): { items: CartItem[]; added: boolean; reason?: string } {
  if (!product.in_stock) {
    return { items, added: false, reason: 'OUT_OF_STOCK' };
  }
  const safeQty = Math.max(1, clampCartQuantity(qty));
  const existing = items.find((i) => i.product_id === product.id);
  if (existing) {
    return {
      added: true,
      items: items.map((i) =>
        i.product_id === product.id
          ? { ...i, quantity: clampCartQuantity(i.quantity + safeQty), product }
          : i
      ),
    };
  }
  return {
    added: true,
    items: [
      ...items,
      {
        id: nextIdFactory(),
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
        subtotalVnd += Number(item.product.price_amount) * item.quantity;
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

export function executeSellerScopedCheckout(params: {
  cartItems: CartItem[];
  shopId: string;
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

  const shopItems = params.cartItems.filter((i) => i.shop_id === params.shopId && i.product);
  if (shopItems.length === 0) {
    return { ok: false, error: 'Không có sản phẩm hợp lệ cho cửa hàng này.' };
  }

  const blockedItem = shopItems.find(
    (i) => i.availability !== 'available' || !i.product?.in_stock
  );
  if (blockedItem) {
    return {
      ok: false,
      error: `Sản phẩm "${blockedItem.product?.name ?? blockedItem.product_id}" đã hết hàng hoặc ngừng bán. Vui lòng bỏ khỏi giỏ trước khi đặt.`,
    };
  }

  if (!params.address) {
    return { ok: false, error: 'Vui lòng chọn địa chỉ giao hàng.' };
  }

  const total = shopItems.reduce(
    (s, i) => s + Number(i.product!.price_amount) * i.quantity,
    0
  );

  const orderId = params.orderIdFactory();
  const newOrder: OrderDetail = {
    id: orderId,
    shop_id: params.shopId,
    status: 'pending',
    payment_method: params.paymentMethod,
    total_amount: String(total),
    currency: 'VND',
    created_at: params.nowIso ?? new Date().toISOString(),
    items: shopItems.map((i) => ({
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

  return {
    ok: true,
    orderId,
    deduplicated: false,
    newOrder,
    // Enforce invariant: only remove purchased Seller items
    nextCartItems: params.cartItems.filter((i) => i.shop_id !== params.shopId),
  };
}
