// ============================================================
// AI SHOPPING & SIMILAR-IN-BUDGET PROVIDER (T03 Contract-Safe)
// - Similar product finder stays strictly within origin category
// - Real GET /recommendations sends ONLY integer limit (1..10) & UUID context_product_id
// - Real POST /ai/chat sends ONLY { question }, handles 401/403/429/503/504/no_match/stale
// - Never invents evidence, never auto-sends on mount, respects opt-in consent
// ============================================================

import type {
  AiAnswer,
  ProductDetail,
  RealRecommendationItem,
  RealRecommendationResponse,
} from '../types';
import type { ApiResult } from '../api/http-core';
import { isUuidString } from '../api/endpoints';
import { parseVndInteger } from '../commerce/cart-logic';
import { getProductEvidenceBreakdown } from '../evidence/evidence-repository';

export type SimilarSearchMode = 'cheaper' | 'within_budget' | 'similar';

export interface SimilarProductSuggestion {
  product: ProductDetail;
  priceVnd: number;
  priceDeltaVnd: number; // negative => cheaper than origin
  priceDeltaLabel: string;
  withinBudget: boolean | null;
  tradeOffNote: string;
  visualEvidenceCount: number;
  catalogSpecCount: number;
}

export interface SimilarProductsResult {
  origin: ProductDetail;
  originPriceVnd: number;
  mode: SimilarSearchMode;
  effectiveBudgetVnd: number | null;
  suggestions: SimilarProductSuggestion[];
  emptyReason: string | null;
  recoveryActions: {
    id: 'increase_budget' | 'clear_budget' | 'show_all_in_category';
    label: string;
    suggestedBudgetVnd?: number;
  }[];
}

/**
 * Finds genuine same-category alternatives for an origin product (T03).
 * Never silently switches to an unrelated category.
 */
export function findSimilarProductsInBudget(params: {
  originProduct: ProductDetail;
  catalog: ProductDetail[];
  budgetLimitVnd: number | null;
  mode: SimilarSearchMode;
  limit?: number;
}): SimilarProductsResult {
  const limit = Math.max(1, Math.min(6, params.limit ?? 4));
  const originPriceVnd = parseVndInteger(params.originProduct.price_amount);
  const sameCategoryPool = params.catalog.filter(
    (p) =>
      p.id !== params.originProduct.id &&
      p.category_id === params.originProduct.category_id &&
      p.in_stock
  );

  const filtered = sameCategoryPool.filter((p) => {
    const price = parseVndInteger(p.price_amount);
    if (params.mode === 'cheaper' && price >= originPriceVnd) {
      return false;
    }
    if (
      params.budgetLimitVnd !== null &&
      params.budgetLimitVnd > 0 &&
      (params.mode === 'within_budget' || params.mode === 'cheaper') &&
      price > params.budgetLimitVnd
    ) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const pa = parseVndInteger(a.price_amount);
    const pb = parseVndInteger(b.price_amount);
    if (params.mode === 'cheaper') return pa - pb || a.id.localeCompare(b.id);
    // Closer price / slightly cheaper preferred
    return Math.abs(pa - originPriceVnd) - Math.abs(pb - originPriceVnd) || pa - pb;
  });

  const originAttrs = Object.keys(params.originProduct.attributes ?? {});

  const suggestions: SimilarProductSuggestion[] = sorted.slice(0, limit).map((product) => {
    const priceVnd = parseVndInteger(product.price_amount);
    const priceDeltaVnd = priceVnd - originPriceVnd;
    const absDiff = Math.abs(priceDeltaVnd).toLocaleString('vi-VN');
    const priceDeltaLabel =
      priceDeltaVnd < 0
        ? `Rẻ hơn ${absDiff} ₫`
        : priceDeltaVnd > 0
        ? `Cao hơn ${absDiff} ₫`
        : 'Cùng mức giá';

    const withinBudget =
      params.budgetLimitVnd !== null && params.budgetLimitVnd > 0
        ? priceVnd <= params.budgetLimitVnd
        : null;

    const ev = getProductEvidenceBreakdown(product.id);
    const candAttrs = Object.keys(product.attributes ?? {});
    const missingComparedToOrigin = originAttrs.filter((k) => !candAttrs.includes(k));
    let tradeOffNote = 'Cùng danh mục, còn hàng.';
    if (missingComparedToOrigin.length > 0) {
      tradeOffNote = `Thiếu thông số đối chiếu so với bản gốc (${missingComparedToOrigin.slice(0, 2).join(', ')}).`;
    } else if (priceDeltaVnd < 0 && ev.visualSupportedCount === 0) {
      tradeOffNote = 'Tiết kiệm chi phí hơn, nhưng chưa có video xác thực hình ảnh thực tế.';
    } else if (priceDeltaVnd > 0) {
      tradeOffNote = `Giá cao hơn ${absDiff} ₫, phù hợp nếu ưu tiên thông số khác cùng danh mục.`;
    }

    return {
      product,
      priceVnd,
      priceDeltaVnd,
      priceDeltaLabel,
      withinBudget,
      tradeOffNote,
      visualEvidenceCount: ev.visualSupportedCount,
      catalogSpecCount: ev.catalogSupportedCount,
    };
  });

  if (suggestions.length > 0) {
    return {
      origin: params.originProduct,
      originPriceVnd,
      mode: params.mode,
      effectiveBudgetVnd: params.budgetLimitVnd,
      suggestions,
      emptyReason: null,
      recoveryActions: [],
    };
  }

  const lowestSameCatPrice =
    sameCategoryPool.length > 0
      ? Math.min(...sameCategoryPool.map((p) => parseVndInteger(p.price_amount)))
      : null;

  const recoveryActions: SimilarProductsResult['recoveryActions'] = [];
  if (
    params.budgetLimitVnd !== null &&
    lowestSameCatPrice !== null &&
    lowestSameCatPrice > params.budgetLimitVnd
  ) {
    recoveryActions.push({
      id: 'increase_budget',
      label: `Tăng ngân sách lên ${lowestSameCatPrice.toLocaleString('vi-VN')} ₫`,
      suggestedBudgetVnd: lowestSameCatPrice,
    });
  }
  if (params.budgetLimitVnd !== null) {
    recoveryActions.push({
      id: 'clear_budget',
      label: 'Bỏ giới hạn ngân sách',
    });
  }
  if (sameCategoryPool.length > 0 && params.mode !== 'similar') {
    recoveryActions.push({
      id: 'show_all_in_category',
      label: `Xem tất cả ${sameCategoryPool.length} món cùng danh mục`,
    });
  }

  const emptyReason =
    sameCategoryPool.length === 0
      ? `Hiện chưa có sản phẩm thay thế khác còn hàng trong cùng danh mục với "${params.originProduct.name}".`
      : params.mode === 'cheaper'
      ? `"${params.originProduct.name}" hiện đã có giá thấp nhất trong nhóm sản phẩm còn hàng cùng danh mục.`
      : `Không có sản phẩm cùng danh mục nằm dưới ngân sách ${params.budgetLimitVnd?.toLocaleString('vi-VN')} ₫.`;

  return {
    origin: params.originProduct,
    originPriceVnd,
    mode: params.mode,
    effectiveBudgetVnd: params.budgetLimitVnd,
    suggestions: [],
    emptyReason,
    recoveryActions,
  };
}

export interface RealRecommendationsViewModel {
  status: 'ok' | 'unauthenticated' | 'rate_limited' | 'error';
  items: RealRecommendationItem[];
  personalized: boolean;
  strategy: string | null;
  fallbackReason: string | null;
  localFilterNotice: string | null;
  retryAfterSec: number | null;
  errorMessage: string | null;
}

/**
 * Contract-safe Real API wrapper for GET /recommendations.
 * - Sends ONLY integer limit (1..10) and valid UUID context_product_id.
 * - Preserves personalized/strategy/fallback_reason without inventing metrics.
 * - Labels any client-side budget post-filter transparently.
 */
export async function fetchRealRecommendationsViewModel(params: {
  fetcher: (req: {
    limit: number;
    context_product_id?: string;
  }) => Promise<ApiResult<RealRecommendationResponse>>;
  limit: number;
  contextProductId?: string | null;
  localBudgetCapVnd?: number | null;
}): Promise<RealRecommendationsViewModel> {
  const safeLimit = Math.max(1, Math.min(10, Math.floor(params.limit || 4)));
  const cleanContext =
    params.contextProductId && isUuidString(params.contextProductId)
      ? params.contextProductId.trim()
      : undefined;

  const res = await params.fetcher({
    limit: safeLimit,
    ...(cleanContext ? { context_product_id: cleanContext } : {}),
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      return {
        status: 'unauthenticated',
        items: [],
        personalized: false,
        strategy: null,
        fallbackReason: null,
        localFilterNotice: null,
        retryAfterSec: null,
        errorMessage: 'Vui lòng đăng nhập để xem gợi ý cá nhân hóa từ máy chủ.',
      };
    }
    if (res.status === 429) {
      return {
        status: 'rate_limited',
        items: [],
        personalized: false,
        strategy: null,
        fallbackReason: null,
        localFilterNotice: null,
        retryAfterSec: res.retryAfterSec ?? 5,
        errorMessage: `Bạn thao tác hơi nhanh. Vui lòng thử lại sau ${res.retryAfterSec ?? 5} giây.`,
      };
    }
    return {
      status: 'error',
      items: [],
      personalized: false,
      strategy: null,
      fallbackReason: null,
      localFilterNotice: null,
      retryAfterSec: res.retryAfterSec ?? null,
      errorMessage: res.error.message || 'Không thể tải gợi ý từ máy chủ.',
    };
  }

  const rawItems = Array.isArray(res.data?.items) ? res.data.items : [];
  let items = rawItems;
  let localFilterNotice: string | null = null;

  if (params.localBudgetCapVnd !== null && params.localBudgetCapVnd !== undefined && params.localBudgetCapVnd > 0) {
    items = rawItems.filter((it) => parseVndInteger(it.product.price_amount) <= params.localBudgetCapVnd!);
    localFilterNotice = `Đang áp dụng bộ lọc ngân sách cục bộ trên máy (≤ ${params.localBudgetCapVnd.toLocaleString('vi-VN')} ₫) trên kết quả từ máy chủ.`;
  }

  return {
    status: 'ok',
    items,
    personalized: Boolean(res.data?.personalized),
    strategy: res.data?.strategy ?? null,
    fallbackReason: res.data?.fallback_reason ?? null,
    localFilterNotice,
    retryAfterSec: null,
    errorMessage: null,
  };
}

export interface RealAiChatViewModel {
  stale?: boolean;
  status: 'answered' | 'no_match' | 'unauthenticated' | 'rate_limited' | 'error';
  message: string;
  products: AiAnswer['products'];
  retryAfterSec: number | null;
}

/**
 * Contract-safe Real API wrapper for POST /ai/chat.
 * - Sends ONLY `{ question }`.
 * - Drops stale late responses via generation token.
 * - Handles 401/403, 429 (Retry-After), 503/504/timeout, and malformed payloads.
 */
export function createRealAiChatRunner(
  fetcher: (question: string) => Promise<ApiResult<AiAnswer>>
) {
  let latestSeq = 0;

  return {
    async ask(question: string): Promise<RealAiChatViewModel> {
      const clean = question.trim().slice(0, 1000);
      if (!clean) {
        return {
          status: 'error',
          message: 'Vui lòng nhập câu hỏi trước khi gửi.',
          products: [],
          retryAfterSec: null,
        };
      }

      latestSeq += 1;
      const mySeq = latestSeq;
      const res = await fetcher(clean);

      if (mySeq !== latestSeq) {
        return {
          stale: true,
          status: 'error',
          message: '',
          products: [],
          retryAfterSec: null,
        };
      }

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          return {
            status: 'unauthenticated',
            message: 'Vui lòng đăng nhập để sử dụng Trợ lý AI.',
            products: [],
            retryAfterSec: null,
          };
        }
        if (res.status === 429) {
          const wait = res.retryAfterSec ?? 5;
          return {
            status: 'rate_limited',
            message: `Đã vượt giới hạn lượt hỏi AI. Vui lòng thử lại sau ${wait} giây.`,
            products: [],
            retryAfterSec: wait,
          };
        }
        return {
          status: 'error',
          message:
            res.status === 503 || res.status === 504 || res.error.code === 'TIMEOUT'
              ? 'Dịch vụ AI đang bận hoặc phản hồi chậm. Vui lòng bấm Thử lại.'
              : res.error.message || 'Không thể kết nối Trợ lý AI.',
          products: [],
          retryAfterSec: res.retryAfterSec ?? null,
        };
      }

      const data = res.data;
      if (!data || (data.status !== 'answered' && data.status !== 'no_match') || !Array.isArray(data.products)) {
        return {
          status: 'error',
          message: 'Phản hồi từ máy chủ AI không đúng định dạng.',
          products: [],
          retryAfterSec: null,
        };
      }

      return {
        status: data.status,
        message: data.message,
        products: data.products,
        retryAfterSec: null,
      };
    },
    cancelPending() {
      latestSeq += 1;
    },
  };
}
