// ============================================================
// WEB VIETNAMESE DIACRITIC-INSENSITIVE SEARCH & FILTER (T01)
// ============================================================

import type { ProductCard } from './types';
import { parseVndInteger } from './commerce-store';

export type WebSortOption = 'default' | 'price-asc' | 'price-desc';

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

export interface WebPriceRangeValidation {
  valid: boolean;
  minVnd: number | null;
  maxVnd: number | null;
  errorMessage: string | null;
}

export function validateWebPriceRange(
  minRaw?: string,
  maxRaw?: string
): WebPriceRangeValidation {
  const cleanMin = (minRaw ?? '').trim();
  const cleanMax = (maxRaw ?? '').trim();

  if (cleanMin && !/^\d+$/.test(cleanMin.replace(/[.,\s]/g, ''))) {
    return {
      valid: false,
      minVnd: null,
      maxVnd: null,
      errorMessage: 'Giá tối thiểu phải là số nguyên không âm.',
    };
  }
  if (cleanMax && !/^\d+$/.test(cleanMax.replace(/[.,\s]/g, ''))) {
    return {
      valid: false,
      minVnd: null,
      maxVnd: null,
      errorMessage: 'Giá tối đa phải là số nguyên không âm.',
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

export function filterAndRankWebProducts<
  T extends ProductCard & { description?: string | null; attributes?: Record<string, unknown> },
>(
  products: T[],
  params: {
    query?: string;
    categoryId?: string | null;
    minPriceRaw?: string;
    maxPriceRaw?: string;
    inStockOnly?: boolean;
    sortBy?: WebSortOption;
  }
): {
  items: T[];
  priceValidation: WebPriceRangeValidation;
} {
  const priceValidation = validateWebPriceRange(params.minPriceRaw, params.maxPriceRaw);
  const normalizedQuery = normalizeVietnameseText(params.query ?? '');
  const tokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];
  const sortBy = params.sortBy ?? 'default';

  const scored: Array<{ product: T; rankScore: number; price: number }> = [];

  for (const p of products) {
    if (params.categoryId && p.category_id !== params.categoryId) continue;
    if (params.inStockOnly && !p.in_stock) continue;

    const price = parseVndInteger(p.price_amount);
    if (priceValidation.valid) {
      if (priceValidation.minVnd !== null && price < priceValidation.minVnd) continue;
      if (priceValidation.maxVnd !== null && price > priceValidation.maxVnd) continue;
    }

    let rankScore = 0;
    if (normalizedQuery) {
      const normName = normalizeVietnameseText(p.name);
      const attrStr = p.attributes
        ? Object.values(p.attributes)
            .map((v) => (Array.isArray(v) ? v.join(' ') : String(v)))
            .join(' ')
        : '';
      const normBlob = normalizeVietnameseText(`${p.name} ${p.description ?? ''} ${attrStr}`);

      if (normName === normalizedQuery) {
        rankScore = 1000;
      } else if (normName.startsWith(normalizedQuery)) {
        rankScore = 700;
      } else if (normName.includes(normalizedQuery)) {
        rankScore = 500;
      } else {
        const nameHits = tokens.filter((t) => normName.includes(t)).length;
        const blobHits = tokens.filter((t) => normBlob.includes(t)).length;
        if (blobHits < tokens.length) continue;
        rankScore = nameHits * 100 + blobHits * 20;
      }
    }

    scored.push({ product: p, rankScore, price });
  }

  if (sortBy === 'price-asc') {
    scored.sort((a, b) => a.price - b.price || b.rankScore - a.rankScore || a.product.id.localeCompare(b.product.id));
  } else if (sortBy === 'price-desc') {
    scored.sort((a, b) => b.price - a.price || b.rankScore - a.rankScore || a.product.id.localeCompare(b.product.id));
  } else if (normalizedQuery) {
    scored.sort((a, b) => b.rankScore - a.rankScore || a.price - b.price || a.product.id.localeCompare(b.product.id));
  }

  return {
    items: scored.map((s) => s.product),
    priceValidation,
  };
}
