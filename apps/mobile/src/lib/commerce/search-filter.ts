// ============================================================
// VIETNAMESE DIACRITIC-INSENSITIVE SEARCH, FILTER & PAGINATION
// Satisfies T01:
// - Normalizes Vietnamese diacritics + đ/Đ -> d, case, whitespace
// - Exact full-name matches rank ahead of partial matches
// - Validates integer VND price ranges (min <= max)
// - Async race guard drops stale responses (A arriving after B)
// - Cursor pagination preserves page 1 data when page 2 fails
// ============================================================

import type { ProductDetail } from '../types';
import { parseVndInteger } from './cart-logic';

export type ProductSortOption = 'default' | 'price_asc' | 'price_desc';

export interface ProductSearchFilterInput {
  query: string;
  categoryId?: string;
  minPriceRaw?: string;
  maxPriceRaw?: string;
  inStockOnly?: boolean;
  sortBy?: ProductSortOption;
}

export interface PriceRangeValidation {
  valid: boolean;
  minVnd: number | null;
  maxVnd: number | null;
  errorMessage: string | null;
}

export function normalizeVietnameseText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validatePriceRange(
  minRaw?: string,
  maxRaw?: string
): PriceRangeValidation {
  const cleanMin = (minRaw ?? '').trim();
  const cleanMax = (maxRaw ?? '').trim();

  if (cleanMin && !/^\d+$/.test(cleanMin.replace(/[.,\s]/g, ''))) {
    return {
      valid: false,
      minVnd: null,
      maxVnd: null,
      errorMessage: 'Giá tối thiểu phải là số nguyên không âm (VND).',
    };
  }
  if (cleanMax && !/^\d+$/.test(cleanMax.replace(/[.,\s]/g, ''))) {
    return {
      valid: false,
      minVnd: null,
      maxVnd: null,
      errorMessage: 'Giá tối đa phải là số nguyên không âm (VND).',
    };
  }

  const minVnd = cleanMin ? parseVndInteger(cleanMin) : null;
  const maxVnd = cleanMax ? parseVndInteger(cleanMax) : null;

  if (minVnd !== null && maxVnd !== null && minVnd > maxVnd) {
    return {
      valid: false,
      minVnd,
      maxVnd,
      errorMessage: 'Giá tối thiểu không được lớn hơn giá tối đa.',
    };
  }

  return { valid: true, minVnd, maxVnd, errorMessage: null };
}

function buildNormalizedProductBlob(p: ProductDetail): string {
  const attrs = p.attributes
    ? Object.values(p.attributes)
        .map((v) => (Array.isArray(v) ? v.join(' ') : String(v)))
        .join(' ')
    : '';
  return normalizeVietnameseText(`${p.name} ${p.description ?? ''} ${attrs}`);
}

export function filterAndRankProducts(
  products: ProductDetail[],
  input: ProductSearchFilterInput
): {
  items: ProductDetail[];
  priceValidation: PriceRangeValidation;
} {
  const priceValidation = validatePriceRange(input.minPriceRaw, input.maxPriceRaw);
  const normalizedQuery = normalizeVietnameseText(input.query ?? '');
  const queryTokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];
  const sortBy = input.sortBy ?? 'default';

  const scored: { product: ProductDetail; rankScore: number; price: number }[] = [];

  for (const product of products) {
    if (input.categoryId && input.categoryId !== 'all' && product.category_id !== input.categoryId) {
      continue;
    }
    if (input.inStockOnly && !product.in_stock) {
      continue;
    }

    const price = parseVndInteger(product.price_amount);
    if (priceValidation.valid) {
      if (priceValidation.minVnd !== null && price < priceValidation.minVnd) continue;
      if (priceValidation.maxVnd !== null && price > priceValidation.maxVnd) continue;
    }

    let rankScore = 0;
    if (normalizedQuery) {
      const normName = normalizeVietnameseText(product.name);
      const normBlob = buildNormalizedProductBlob(product);

      if (normName === normalizedQuery) {
        rankScore = 1000;
      } else if (normName.startsWith(normalizedQuery)) {
        rankScore = 700;
      } else if (normName.includes(normalizedQuery)) {
        rankScore = 500;
      } else {
        const nameTokenHits = queryTokens.filter((t) => normName.includes(t)).length;
        const blobTokenHits = queryTokens.filter((t) => normBlob.includes(t)).length;
        if (blobTokenHits < queryTokens.length) {
          continue;
        }
        rankScore = nameTokenHits * 100 + blobTokenHits * 20;
      }
    }

    scored.push({ product, rankScore, price });
  }

  if (sortBy === 'price_asc') {
    scored.sort((a, b) => a.price - b.price || b.rankScore - a.rankScore || a.product.id.localeCompare(b.product.id));
  } else if (sortBy === 'price_desc') {
    scored.sort((a, b) => b.price - a.price || b.rankScore - a.rankScore || a.product.id.localeCompare(b.product.id));
  } else if (normalizedQuery) {
    scored.sort((a, b) => b.rankScore - a.rankScore || a.price - b.price || a.product.id.localeCompare(b.product.id));
  }

  return {
    items: scored.map((s) => s.product),
    priceValidation,
  };
}

/**
 * Prevents stale out-of-order async search responses (query A arriving after query B)
 * from overwriting fresher search results.
 */
export function createAsyncSearchCoordinator<T>() {
  let latestGeneration = 0;

  return {
    async run(fetcher: () => Promise<T>): Promise<{ stale: boolean; data?: T }> {
      latestGeneration += 1;
      const myGen = latestGeneration;
      const data = await fetcher();
      if (myGen !== latestGeneration) {
        return { stale: true };
      }
      return { stale: false, data };
    },
    cancelAll() {
      latestGeneration += 1;
    },
  };
}

/**
 * Pure cursor pagination state reducer: preserves previously loaded pages if next page fails.
 */
export interface PaginatedCatalogState<T> {
  items: T[];
  nextCursor: string | null;
  loadMoreError: string | null;
}

export function applyPaginatedPageResult<T extends { id: string }>(
  prev: PaginatedCatalogState<T>,
  result:
    | { ok: true; items: T[]; nextCursor: string | null; reset?: boolean }
    | { ok: false; errorMessage: string }
): PaginatedCatalogState<T> {
  if (!result.ok) {
    return {
      ...prev,
      loadMoreError: result.errorMessage,
    };
  }
  if (result.reset) {
    return {
      items: result.items,
      nextCursor: result.nextCursor,
      loadMoreError: null,
    };
  }
  const seen = new Set(prev.items.map((i) => i.id));
  const merged = [...prev.items];
  for (const item of result.items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return {
    items: merged,
    nextCursor: result.nextCursor,
    loadMoreError: null,
  };
}
