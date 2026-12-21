import type { RecommendationResult } from '@/lib/types';

export function normalizeVietnameseMobile(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (ch) => (ch === 'Đ' ? 'D' : 'd'))
    .toLowerCase()
    .trim();
}

export function matchesVietnameseMobile(text: string, query: string): boolean {
  const cleanQuery = normalizeVietnameseMobile(query);
  if (!cleanQuery) return true;
  const hay = normalizeVietnameseMobile(text);
  return cleanQuery.split(/\s+/).every((token) => hay.includes(token));
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidLikeMobile(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function filterRealMobileProductIds(
  ids: string[],
  validCatalogIds?: string[]
): string[] {
  const validSet = validCatalogIds ? new Set(validCatalogIds) : null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    if (validSet) {
      if (!validSet.has(id)) continue;
    } else if (!isUuidLikeMobile(id)) {
      continue;
    }
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function mergeUniqueMobileById<T extends { id: string }>(
  existing: T[],
  incoming: T[]
): T[] {
  const seen = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export function resolveMobileCheckoutSelection(
  availableItems: { id: string; product_id: string }[],
  params: {
    productId?: string | null;
    cartItemIds?: string[] | null;
  }
): string[] {
  const availableIdSet = new Set(availableItems.map((i) => i.id));

  if (params.cartItemIds && params.cartItemIds.length > 0) {
    const explicit = Array.from(new Set(params.cartItemIds)).filter((id) =>
      availableIdSet.has(id)
    );
    if (explicit.length > 0) return explicit;
  }

  if (params.productId) {
    const matched = availableItems.find((i) => i.product_id === params.productId);
    if (matched) return [matched.id];
  }

  return availableItems.map((i) => i.id);
}

export function getMobileItemQty(
  map: Record<string, number>,
  productId: string
): number {
  const val = map[productId];
  if (typeof val !== 'number' || !Number.isFinite(val)) return 1;
  return Math.max(1, Math.min(10, Math.round(val)));
}

export function setMobileItemQty(
  map: Record<string, number>,
  productId: string,
  nextQty: number
): Record<string, number> {
  const clamped = Math.max(1, Math.min(10, Math.round(nextQty)));
  return { ...map, [productId]: clamped };
}

export function formatMobileShopFallback(shopId: string): string {
  const trimmed = shopId.trim();
  if (!trimmed) return 'Cửa hàng SmartShop';
  if (isUuidLikeMobile(trimmed)) {
    return `Cửa hàng #${trimmed.slice(0, 6).toUpperCase()}`;
  }
  return trimmed;
}

export function describeRecommendationStrategyVi(
  meta?: Pick<RecommendationResult, 'strategy' | 'personalized' | 'fallback_reason'> | null
): { badge: string; description: string } {
  if (!meta) {
    return {
      badge: 'Danh mục nổi bật',
      description: 'Đang hiển thị gợi ý từ danh mục sản phẩm hiện có.',
    };
  }
  if (meta.personalized && meta.strategy === 'content') {
    return {
      badge: 'Cá nhân hóa',
      description: 'Gợi ý theo sản phẩm và danh mục bạn quan tâm gần đây trên hệ thống.',
    };
  }
  if (meta.strategy === 'popularity') {
    return {
      badge: 'Phổ biến',
      description: meta.fallback_reason
        ? 'Chưa đủ lịch sử tương tác — đang hiển thị sản phẩm phổ biến trong danh mục.'
        : 'Các sản phẩm được quan tâm nhiều trong danh mục hiện tại.',
    };
  }
  if (meta.strategy === 'recent') {
    return {
      badge: 'Mới cập nhật',
      description: meta.fallback_reason
        ? 'Chưa đủ dữ liệu cá nhân hóa — đang hiển thị các sản phẩm mới cập nhật.'
        : 'Các sản phẩm mới cập nhật gần đây trong danh mục.',
    };
  }
  return {
    badge: 'Gợi ý hệ thống',
    description: 'Các sản phẩm phù hợp được trả về từ hệ thống gợi ý SmartShop.',
  };
}

export function isLikelyExpoWebCorsError(
  errorMessage: string | null | undefined,
  platformOs: string
): boolean {
  if (platformOs !== 'web' || !errorMessage) return false;
  const lower = errorMessage.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('cors') ||
    lower.includes('không thể kết nối') ||
    lower.includes('không có kết nối') ||
    lower.includes('load failed')
  );
}
