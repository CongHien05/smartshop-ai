// ============================================================
// SMARTSHOP AI V4 — INTENTPILOT MISSION PLANNER
// Goal-oriented purchase decision planner grounded strictly in
// verified catalog items and TrustLens claims.
// Respects 1-Seller-per-Checkout rule; never auto-purchases.
// ============================================================

import type { ProductDetail } from './types';
import { MOCK_PRODUCTS, MOCK_CATEGORIES, MOCK_SHOPS } from './mocks/index';
import { REQUIREMENT_OPTIONS } from './recommendation-demo-engine';
import { getTrustLensClaimsForProduct, type TrustLensClaim } from './trustlens-claims';

export interface ShoppingMissionInput {
  missionText: string;
  budgetVnd: number | null;
  requiredCategoryIds: string[];
  mustHaveRequirements: string[];
  optionalRequirements: string[];
}

export interface MissionSelectedProduct {
  product: ProductDetail;
  categoryName: string;
  shopName: string;
  matchedMustHaves: string[];
  matchedOptionals: string[];
  missingDataWarnings: string[];
  trustLensClaims: TrustLensClaim[];
  alternativeProduct?: {
    id: string;
    name: string;
    price_amount: string;
    reason: string;
  };
}

export interface SellerScopedCheckoutGroup {
  shopId: string;
  shopName: string;
  products: ProductDetail[];
  subtotalVnd: number;
}

export interface ShoppingMissionPlan {
  parsedBudgetVnd: number | null;
  selectedItems: MissionSelectedProduct[];
  totalEstimatedVnd: number;
  withinBudget: boolean | null;
  unfulfilledNeeds: string[];
  tradeOffs: string[];
  sellerGroups: SellerScopedCheckoutGroup[];
}

export function parseBudgetFromMissionText(text: string): number | null {
  const q = text.toLowerCase();
  const trMatch = q.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|triệu)/);
  if (trMatch) {
    return Math.round(Number(trMatch[1].replace(',', '.')) * 1_000_000);
  }
  const kMatch = q.match(/(\d+)\s*k/);
  if (kMatch) {
    return Number(kMatch[1]) * 1000;
  }
  return null;
}

function getSearchText(p: ProductDetail): string {
  const attrs = Object.values(p.attributes ?? {})
    .map((v) => (Array.isArray(v) ? v.join(' ') : String(v)))
    .join(' ');
  return `${p.name} ${p.description ?? ''} ${attrs}`.toLowerCase();
}

export function planShoppingMission(input: ShoppingMissionInput): ShoppingMissionPlan {
  const parsedBudget =
    input.budgetVnd !== null && input.budgetVnd > 0
      ? input.budgetVnd
      : parseBudgetFromMissionText(input.missionText);

  const missionLower = input.missionText.toLowerCase();
  const inStockCatalog = MOCK_PRODUCTS.filter((p) => p.in_stock);

  // Determine target categories: explicit ones OR inferred from mission keywords
  let targetCategoryIds = [...input.requiredCategoryIds];
  if (targetCategoryIds.length === 0) {
    const keywordCatPairs: Array<{ kw: string[]; catId: string }> = [
      { kw: ['tai nghe', 'loa', 'đồng hồ', 'điện tử', 'webcam'], catId: 'cat-01' },
      { kw: ['áo', 'quần', 'giày', 'thời trang', 'chạy bộ'], catId: 'cat-02' },
      { kw: ['balo', 'túi'], catId: 'cat-03' },
      { kw: ['đèn', 'nồi chiên', 'học', 'làm việc', 'nhà'], catId: 'cat-04' },
      { kw: ['dây nhảy', 'gym', 'thể thao'], catId: 'cat-06' },
    ];
    for (const pair of keywordCatPairs) {
      if (pair.kw.some((k) => missionLower.includes(k))) {
        targetCategoryIds.push(pair.catId);
      }
    }
    targetCategoryIds = Array.from(new Set(targetCategoryIds));
  }

  // Also check explicit product keyword mentions (e.g. "tai nghe", "đèn", "loa")
  const itemSlots = ['tai nghe', 'đèn', 'loa', 'áo', 'quần', 'giày', 'balo', 'đồng hồ', 'webcam', 'dây nhảy'];
  const requestedSlots = itemSlots.filter((slot) => missionLower.includes(slot));

  const chosenProducts: ProductDetail[] = [];
  const chosenIds = new Set<string>();
  const unfulfilledNeeds: string[] = [];

  // 1. Try fulfilling specific requested slots first
  for (const slot of requestedSlots) {
    const matches = inStockCatalog
      .filter((p) => !chosenIds.has(p.id) && getSearchText(p).includes(slot))
      .sort((a, b) => Number(a.price_amount) - Number(b.price_amount));

    if (matches.length === 0) {
      unfulfilledNeeds.push(
        `Không tìm thấy sản phẩm "${slot}" còn hàng trong Catalog Demo hiện tại (dữ liệu thật chưa có mặt hàng này).`
      );
    } else {
      const pick = matches[0];
      chosenProducts.push(pick);
      chosenIds.add(pick.id);
    }
  }

  // 2. Ensure each required category has at least 1 candidate
  for (const catId of targetCategoryIds) {
    if (chosenProducts.some((p) => p.category_id === catId)) continue;
    const matches = inStockCatalog
      .filter((p) => !chosenIds.has(p.id) && p.category_id === catId)
      .sort((a, b) => Number(a.price_amount) - Number(b.price_amount));

    if (matches.length > 0) {
      chosenProducts.push(matches[0]);
      chosenIds.add(matches[0].id);
    } else {
      const catName = MOCK_CATEGORIES.find((c) => c.id === catId)?.name ?? catId;
      unfulfilledNeeds.push(`Danh mục "${catName}" hiện không có sản phẩm còn hàng.`);
    }
  }

  // 3. Fallback if user wrote a generic mission with no slot/category hit
  if (chosenProducts.length === 0 && requestedSlots.length === 0) {
    for (const p of inStockCatalog.slice(0, 2)) {
      chosenProducts.push(p);
      chosenIds.add(p.id);
    }
  }

  const selectedItems: MissionSelectedProduct[] = chosenProducts.map((product) => {
    const cat = MOCK_CATEGORIES.find((c) => c.id === product.category_id);
    const shop = MOCK_SHOPS.find((s) => s.id === product.shop_id);
    const text = getSearchText(product);

    const matchedMustHaves = input.mustHaveRequirements.filter((id) => {
      const opt = REQUIREMENT_OPTIONS.find((o) => o.id === id);
      return opt ? opt.keywords.some((kw) => text.includes(kw)) : false;
    });

    const matchedOptionals = input.optionalRequirements.filter((id) => {
      const opt = REQUIREMENT_OPTIONS.find((o) => o.id === id);
      return opt ? opt.keywords.some((kw) => text.includes(kw)) : false;
    });

    const missingDataWarnings: string[] = [];
    if (!product.attributes || !('brand' in product.attributes)) {
      missingDataWarnings.push('Chưa có thông tin thương hiệu');
    }
    const claims = getTrustLensClaimsForProduct(product.id);
    if (claims.length === 0) {
      missingDataWarnings.push('Chưa có tuyên bố kiểm chứng TrustLens');
    }

    // Cheaper or same-category alternative
    const alt = inStockCatalog
      .filter(
        (p) =>
          p.id !== product.id &&
          p.category_id === product.category_id &&
          Number(p.price_amount) < Number(product.price_amount)
      )
      .sort((a, b) => Number(a.price_amount) - Number(b.price_amount))[0];

    return {
      product,
      categoryName: cat?.name ?? 'Chưa phân loại',
      shopName: shop?.name ?? product.shop_id,
      matchedMustHaves,
      matchedOptionals,
      missingDataWarnings,
      trustLensClaims: claims,
      alternativeProduct: alt
        ? {
            id: alt.id,
            name: alt.name,
            price_amount: alt.price_amount,
            reason: `Cùng danh mục "${cat?.name ?? ''}" với mức giá niêm yết thấp hơn.`,
          }
        : undefined,
    };
  });

  const totalEstimatedVnd = selectedItems.reduce(
    (sum, item) => sum + Number(item.product.price_amount),
    0
  );
  const withinBudget = parsedBudget !== null ? totalEstimatedVnd <= parsedBudget : null;

  // Group by Seller (strict 1-Seller-per-Checkout rule)
  const sellerMap = new Map<string, SellerScopedCheckoutGroup>();
  for (const item of selectedItems) {
    const existing = sellerMap.get(item.product.shop_id) ?? {
      shopId: item.product.shop_id,
      shopName: item.shopName,
      products: [],
      subtotalVnd: 0,
    };
    existing.products.push(item.product);
    existing.subtotalVnd += Number(item.product.price_amount);
    sellerMap.set(item.product.shop_id, existing);
  }
  const sellerGroups = Array.from(sellerMap.values());

  const tradeOffs: string[] = [];
  if (withinBudget === false && parsedBudget !== null) {
    tradeOffs.push(
      `Tổng dự kiến ${totalEstimatedVnd.toLocaleString('vi-VN')} ₫ vượt ngân sách ${parsedBudget.toLocaleString('vi-VN')} ₫ — cân nhắc bỏ bớt 1 món hoặc chọn sản phẩm thay thế giá thấp hơn.`
    );
  }
  if (sellerGroups.length > 1) {
    tradeOffs.push(
      `Kế hoạch gồm ${sellerGroups.length} Seller khác nhau. Theo quy tắc hệ thống, mỗi giao dịch Checkout chỉ xử lý 1 Seller, nên bạn sẽ thanh toán tách thành ${sellerGroups.length} đơn riêng.`
    );
  }
  if (input.mustHaveRequirements.length > 0) {
    const unmet = selectedItems.filter(
      (i) => i.matchedMustHaves.length < input.mustHaveRequirements.length
    );
    if (unmet.length > 0) {
      tradeOffs.push(
        `Một số sản phẩm (${unmet.map((u) => u.product.name).join(', ')}) chưa đáp ứng đủ toàn bộ tiêu chí bắt buộc đã chọn.`
      );
    }
  }
  if (tradeOffs.length === 0) {
    tradeOffs.push('Bộ sản phẩm đạt cân bằng tốt giữa ngân sách dự kiến và bằng chứng hiện có.');
  }

  return {
    parsedBudgetVnd: parsedBudget,
    selectedItems,
    totalEstimatedVnd,
    withinBudget,
    unfulfilledNeeds,
    tradeOffs,
    sellerGroups,
  };
}
