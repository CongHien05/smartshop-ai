// ============================================================
// GIFT BOX PARTIAL-ADD ENGINE, PRICE SNAPSHOT DISCIPLINE,
// SELLER GROUPING & GIFT COMPARISON BUILDER (Mobile Pure Logic)
// ============================================================

import type { ProductCard, ProductDetail } from '../types';
import { parseVndInteger } from '../commerce/cart-logic';
import { scoreProductForInterests, type GiftInterestId } from './gift-engine';

export interface CartAddMutationOutcome {
  ok: boolean;
  addedQty: number;
  nextQty: number;
  reason?: string;
  message?: string;
}

export interface GiftBoxAddedItemResult {
  productId: string;
  name: string;
  addedQty: number;
  nextQty: number;
}

export interface GiftBoxFailedItemResult {
  productId: string;
  name: string;
  reasonCode: string;
  reasonMessage: string;
}

export interface GiftBoxBatchAddResult {
  status: 'all_succeeded' | 'partial' | 'all_failed' | 'empty';
  succeeded: GiftBoxAddedItemResult[];
  failed: GiftBoxFailedItemResult[];
}

function describeFailureReason(reasonCode?: string, fallbackMsg?: string): string {
  switch (reasonCode) {
    case 'LIMIT_REACHED':
      return 'Đã đạt giới hạn tối đa 10 sản phẩm/SKU trong giỏ';
    case 'OUT_OF_STOCK':
      return 'Sản phẩm tạm hết hàng';
    case 'UNAVAILABLE':
      return 'Sản phẩm không còn khả dụng';
    default:
      return fallbackMsg || 'Không thể thêm vào giỏ hàng';
  }
}

/**
 * Executes real per-item cart mutations for a Gift Box (or retry subset).
 * - Checks the ACTUAL return value of `addItemFn` for every SKU.
 * - Never marks a product succeeded unless `outcome.ok && outcome.addedQty > 0`.
 * - Caller passes `onlyProductIds` on retry so previously succeeded items are NEVER duplicated!
 */
export function executeGiftBoxBatchAdd(params: {
  items: ProductDetail[];
  onlyProductIds?: string[];
  addItemFn: (product: ProductCard, qty: number) => CartAddMutationOutcome;
}): GiftBoxBatchAddResult {
  const uniqueIds = new Set<string>();
  const targets = params.items.filter((item) => {
    if (params.onlyProductIds && !params.onlyProductIds.includes(item.id)) {
      return false;
    }
    if (uniqueIds.has(item.id)) return false;
    uniqueIds.add(item.id);
    return true;
  });

  if (targets.length === 0) {
    return { status: 'empty', succeeded: [], failed: [] };
  }

  const succeeded: GiftBoxAddedItemResult[] = [];
  const failed: GiftBoxFailedItemResult[] = [];

  for (const prod of targets) {
    if (!prod.in_stock) {
      failed.push({
        productId: prod.id,
        name: prod.name,
        reasonCode: 'OUT_OF_STOCK',
        reasonMessage: describeFailureReason('OUT_OF_STOCK'),
      });
      continue;
    }

    const outcome = params.addItemFn(prod, 1);
    if (outcome.ok && outcome.addedQty > 0) {
      succeeded.push({
        productId: prod.id,
        name: prod.name,
        addedQty: outcome.addedQty,
        nextQty: outcome.nextQty,
      });
    } else {
      const code = outcome.reason ?? 'ADD_FAILED';
      failed.push({
        productId: prod.id,
        name: prod.name,
        reasonCode: code,
        reasonMessage: describeFailureReason(code, outcome.message),
      });
    }
  }

  const status: GiftBoxBatchAddResult['status'] =
    failed.length === 0
      ? 'all_succeeded'
      : succeeded.length === 0
        ? 'all_failed'
        : 'partial';

  return { status, succeeded, failed };
}

/**
 * Preserves existing price snapshots for unchanged items in the Gift Box!
 * Only adds live price for newly inserted IDs and drops removed IDs.
 * Ensures swapping or adding product B NEVER silently confirms a pending price change on product A!
 */
export function updatePriceSnapshotPreservingExisting(params: {
  prevSnapshot: Record<string, number>;
  nextProductIds: string[];
  catalogProducts: ProductDetail[];
}): Record<string, number> {
  const nextSnap: Record<string, number> = {};
  for (const id of params.nextProductIds) {
    if (typeof params.prevSnapshot[id] === 'number') {
      nextSnap[id] = params.prevSnapshot[id];
    } else {
      const found = params.catalogProducts.find((p) => p.id === id);
      if (found) {
        nextSnap[id] = parseVndInteger(found.price_amount);
      }
    }
  }
  return nextSnap;
}

export interface GiftBoxSellerGroup {
  shopId: string;
  shopName: string;
  items: ProductDetail[];
  subtotalVnd: number;
}

export function groupGiftBoxItemsBySeller(params: {
  items: ProductDetail[];
  resolveShopName: (shopId: string) => string;
}): GiftBoxSellerGroup[] {
  const map = new Map<string, GiftBoxSellerGroup>();
  for (const item of params.items) {
    let group = map.get(item.shop_id);
    if (!group) {
      group = {
        shopId: item.shop_id,
        shopName: params.resolveShopName(item.shop_id),
        items: [],
        subtotalVnd: 0,
      };
      map.set(item.shop_id, group);
    }
    group.items.push(item);
    group.subtotalVnd += parseVndInteger(item.price_amount);
  }
  return Array.from(map.values());
}

export interface GiftComparisonEntry {
  product: ProductDetail;
  priceVnd: number;
  budgetFitStatus: 'no_budget' | 'within' | 'over';
  budgetDeltaVnd: number | null;
  budgetFitLabel: string;
  reason: string;
  specEntries: { key: string; value: string }[];
}

/**
 * Builds truthful comparison rows for up to 3 gift candidates using ONLY real catalog fields.
 * Never fabricates ratings, sold counts, or nonexistent specifications.
 */
export function buildGiftComparisonEntries(params: {
  products: ProductDetail[];
  interests: GiftInterestId[];
  budgetVnd: number | null;
}): GiftComparisonEntry[] {
  return params.products.slice(0, 3).map((product) => {
    const priceVnd = parseVndInteger(product.price_amount);
    const { reason } = scoreProductForInterests(product, params.interests);
    let budgetFitStatus: GiftComparisonEntry['budgetFitStatus'] = 'no_budget';
    let budgetDeltaVnd: number | null = null;
    let budgetFitLabel = 'Không giới hạn ngân sách';

    if (params.budgetVnd !== null && params.budgetVnd > 0) {
      budgetDeltaVnd = params.budgetVnd - priceVnd;
      if (budgetDeltaVnd >= 0) {
        budgetFitStatus = 'within';
        budgetFitLabel =
          budgetDeltaVnd === 0
            ? 'Vừa khít ngân sách'
            : `Trong ngân sách · dư ${budgetDeltaVnd.toLocaleString('vi-VN')} ₫`;
      } else {
        budgetFitStatus = 'over';
        budgetFitLabel = `Vượt ngân sách ${Math.abs(budgetDeltaVnd).toLocaleString('vi-VN')} ₫`;
      }
    }

    const specEntries = product.attributes
      ? Object.entries(product.attributes)
          .filter(([, val]) => val !== null && val !== undefined && String(val).trim() !== '')
          .slice(0, 4)
          .map(([k, val]) => ({
            key: k.replace(/_/g, ' '),
            value: Array.isArray(val) ? val.join(', ') : String(val),
          }))
      : [];

    return {
      product,
      priceVnd,
      budgetFitStatus,
      budgetDeltaVnd,
      budgetFitLabel,
      reason,
      specEntries,
    };
  });
}
