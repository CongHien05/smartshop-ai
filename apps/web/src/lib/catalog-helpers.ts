// Pure helpers for catalog pagination, Vietnamese normalization, checkout selection, and per-product quantities.

export function normalizeVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function matchesVietnameseQuery(text: string, query: string): boolean {
  const q = normalizeVietnamese(query);
  if (!q) return true;
  const hay = normalizeVietnamese(text);
  return q.split(/\s+/).every((token) => hay.includes(token));
}

export function mergeUniqueById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[]
): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const item of existing) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export function isUuidLike(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function filterRealProductIds(
  ids: readonly string[],
  validCatalogIds?: ReadonlySet<string>
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    if (/^prod-\d+$/i.test(id)) continue;
    if (validCatalogIds && validCatalogIds.size > 0 && !validCatalogIds.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export interface SelectableCartItem {
  id: string;
  product_id: string;
  shop_id: string;
  availability: string;
}

/**
 * Resolves initial checkout selection safely:
 * - If explicit `preferredCartItemIds` are supplied, select ONLY those available items (same single shop).
 * - If `preferredProductId` (Buy Now) is supplied, select ONLY that product's cart item (not the whole shop).
 * - Else if `preferredShopId` is supplied, select available items of that shop.
 * - Else return [] so the buyer makes an explicit choice.
 */
export function resolveInitialCheckoutSelection(
  availableItems: readonly SelectableCartItem[],
  options: {
    preferredShopId?: string | null;
    preferredProductId?: string | null;
    preferredCartItemIds?: readonly string[] | null;
  }
): string[] {
  const available = availableItems.filter((i) => i.availability === 'available');
  if (options.preferredCartItemIds && options.preferredCartItemIds.length > 0) {
    const requested = new Set(options.preferredCartItemIds);
    const matched = available.filter((i) => requested.has(i.id));
    if (matched.length === 0) return [];
    const shopId = matched[0].shop_id;
    return matched.filter((i) => i.shop_id === shopId).map((i) => i.id);
  }
  if (options.preferredProductId) {
    const match = available.find(
      (i) =>
        i.product_id === options.preferredProductId &&
        (!options.preferredShopId || i.shop_id === options.preferredShopId)
    );
    return match ? [match.id] : [];
  }
  if (options.preferredShopId) {
    return available.filter((i) => i.shop_id === options.preferredShopId).map((i) => i.id);
  }
  return [];
}

export function getProductQuantity(
  qtyMap: Readonly<Record<string, number>>,
  productId: string,
  fallback = 1
): number {
  const raw = qtyMap[productId];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(1, Math.min(10, Math.floor(raw)));
}

export function setProductQuantity(
  qtyMap: Readonly<Record<string, number>>,
  productId: string,
  nextQty: number
): Record<string, number> {
  const clamped = Math.max(1, Math.min(10, Math.floor(nextQty)));
  return { ...qtyMap, [productId]: clamped };
}
