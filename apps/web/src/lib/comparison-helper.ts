// ============================================================
// SMARTSHOP AI V3 — DETERMINISTIC SMART PRODUCT COMPARISON
// Rule-based comparison across 2–4 products using verified
// catalog attributes, budget constraints, and video evidence.
// Missing attributes are explicitly marked "Chưa có thông tin".
// ============================================================

import type { ProductDetail } from './types';
import { MOCK_PRODUCTS, MOCK_CATEGORIES, MOCK_SHOPS } from './mocks/index';
import { getEvidenceForProduct, type VideoEvidenceMarker } from './v3-fixtures';
import { REQUIREMENT_OPTIONS } from './recommendation-demo-engine';

export interface ComparedProductRow {
  product: ProductDetail;
  categoryName: string;
  shopName: string;
  brand: string;
  specsSummary: Array<{ key: string; value: string }>;
  evidenceMarkers: VideoEvidenceMarker[];
  matchedRequirements: string[];
  budgetFitLabel: string;
  budgetDeltaVnd: number | null;
  isWithinBudget: boolean | null;
  missingFields: string[];
}

export interface AlignedWebCompareAttribute {
  key: string;
  values: string[];
  differs: boolean;
}

export interface ComparisonDecisionSummary {
  isCrossCategory: boolean;
  alignedAttributes: AlignedWebCompareAttribute[];
  bestForRequirements: {
    productId: string;
    productName: string;
    reason: string;
  } | null;
  bestForBudget: {
    productId: string;
    productName: string;
    reason: string;
  } | null;
  tradeOffs: string[];
  missingInformation: string[];
  recommendationReasons: string[];
}

export function buildComparisonAnalysis(params: {
  productIds: string[];
  budgetLimitVnd: number | null;
  requirements: string[];
}): {
  rows: ComparedProductRow[];
  decision: ComparisonDecisionSummary;
} {
  const uniqueIds = Array.from(new Set(params.productIds)).slice(0, 4);
  const products = uniqueIds
    .map((id) => MOCK_PRODUCTS.find((p) => p.id === id))
    .filter((p): p is ProductDetail => Boolean(p));

  const rows: ComparedProductRow[] = products.map((product) => {
    const cat = MOCK_CATEGORIES.find((c) => c.id === product.category_id);
    const shop = MOCK_SHOPS.find((s) => s.id === product.shop_id);
    const attrs = product.attributes ?? {};
    const brandRaw = attrs['brand'];
    const brand = typeof brandRaw === 'string' && brandRaw.trim() ? brandRaw : 'Chưa có thông tin';

    const specsSummary = Object.entries(attrs)
      .filter(([k]) => k !== 'brand')
      .map(([k, v]) => ({
        key: k,
        value: Array.isArray(v) ? v.join(', ') : String(v),
      }));

    const evidenceMarkers = getEvidenceForProduct(product.id);
    const searchText = `${product.name} ${product.description ?? ''} ${specsSummary
      .map((s) => `${s.key} ${s.value}`)
      .join(' ')}`.toLowerCase();

    const matchedRequirements = params.requirements.filter((reqId) => {
      const opt = REQUIREMENT_OPTIONS.find((o) => o.id === reqId);
      return opt ? opt.keywords.some((kw) => searchText.includes(kw)) : false;
    });

    const price = Math.round(Number(product.price_amount));
    let budgetFitLabel = 'Chưa đặt ngân sách';
    let isWithinBudget: boolean | null = null;
    let budgetDeltaVnd: number | null = null;
    if (params.budgetLimitVnd !== null && params.budgetLimitVnd > 0) {
      budgetDeltaVnd = params.budgetLimitVnd - price;
      if (price <= params.budgetLimitVnd) {
        budgetFitLabel = `Còn ${budgetDeltaVnd.toLocaleString('vi-VN')} ₫`;
        isWithinBudget = true;
      } else {
        budgetFitLabel = `Vượt ${Math.abs(budgetDeltaVnd).toLocaleString('vi-VN')} ₫`;
        isWithinBudget = false;
      }
    }

    const missingFields: string[] = [];
    if (brand === 'Chưa có thông tin') missingFields.push('Thương hiệu');
    if (specsSummary.length === 0) missingFields.push('Thông số kỹ thuật');
    if (evidenceMarkers.length === 0) missingFields.push('Bằng chứng video');
    if (!product.description) missingFields.push('Mô tả chi tiết');

    return {
      product,
      categoryName: cat?.name ?? 'Chưa có thông tin',
      shopName: shop?.name ?? 'Chưa có thông tin',
      brand,
      specsSummary,
      evidenceMarkers,
      matchedRequirements,
      budgetFitLabel,
      budgetDeltaVnd,
      isWithinBudget,
      missingFields,
    };
  });

  const isCrossCategory = new Set(rows.map((r) => r.product.category_id)).size > 1;
  const alignedAttributes: AlignedWebCompareAttribute[] = [];
  if (rows.length >= 2 && !isCrossCategory) {
    const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r.product.attributes ?? {}))));
    for (const key of keys) {
      const values = rows.map((r) => {
        const raw = r.product.attributes?.[key];
        if (raw === undefined || raw === null || raw === '') return 'Chưa có thông tin';
        return Array.isArray(raw) ? raw.join(', ') : String(raw);
      });
      alignedAttributes.push({ key, values, differs: new Set(values).size > 1 });
    }
  }

  // Build deterministic "AI-assisted decision"
  if (rows.length < 2) {
    return {
      rows,
      decision: {
        isCrossCategory: false,
        alignedAttributes: [],
        bestForRequirements: null,
        bestForBudget: null,
        tradeOffs: [],
        missingInformation: [],
        recommendationReasons: ['Chọn ít nhất 2 sản phẩm để hệ thống phân tích và so sánh.'],
      },
    };
  }

  const inStockRows = rows.filter((r) => r.product.in_stock);
  const candidateRows = inStockRows.length > 0 ? inStockRows : rows;

  // 1. Best fit for requirements (match count desc, then evidence count desc, then price asc)
  const reqSorted = [...candidateRows].sort(
    (a, b) =>
      b.matchedRequirements.length - a.matchedRequirements.length ||
      b.evidenceMarkers.length - a.evidenceMarkers.length ||
      Number(a.product.price_amount) - Number(b.product.price_amount)
  );
  const bestReq = reqSorted[0];

  // 2. Best budget fit (within budget first, lowest price among in-stock)
  const budgetSorted = [...candidateRows].sort((a, b) => {
    const aOk = a.isWithinBudget === false ? 1 : 0;
    const bOk = b.isWithinBudget === false ? 1 : 0;
    if (aOk !== bOk) return aOk - bOk;
    return Number(a.product.price_amount) - Number(b.product.price_amount);
  });
  const bestBudget = budgetSorted[0];

  // 3. Trade-offs
  const tradeOffs: string[] = [];
  if (bestReq.product.id !== bestBudget.product.id) {
    const priceDiff =
      Number(bestReq.product.price_amount) - Number(bestBudget.product.price_amount);
    if (priceDiff > 0) {
      tradeOffs.push(
        `${bestReq.product.name} đáp ứng nhiều tiêu chí hơn nhưng có giá cao hơn ${priceDiff.toLocaleString(
          'vi-VN'
        )} ₫ so với ${bestBudget.product.name}.`
      );
    }
  }
  const outOfStock = rows.filter((r) => !r.product.in_stock);
  if (outOfStock.length > 0) {
    tradeOffs.push(
      `Sản phẩm tạm hết hàng (${outOfStock.map((o) => o.product.name).join(', ')}) không thể đặt mua ngay.`
    );
  }
  const distinctShops = new Set(rows.map((r) => r.product.shop_id));
  if (distinctShops.size > 1) {
    tradeOffs.push(
      'Các sản phẩm thuộc nhiều Seller khác nhau — theo quy định hệ thống, mỗi đơn checkout chỉ áp dụng cho 1 Seller.'
    );
  }
  if (tradeOffs.length === 0) {
    tradeOffs.push('Các sản phẩm cùng phân khúc và đều còn hàng; cân nhắc dựa trên thông số chi tiết hoặc bằng chứng video.');
  }

  // 4. Missing information
  const missingInformation = rows
    .filter((r) => r.missingFields.length > 0)
    .map((r) => `${r.product.name}: thiếu ${r.missingFields.join(', ')}.`);

  // 5. Reasons
  const recommendationReasons: string[] = [
    `Đề xuất không mặc định chọn sản phẩm đắt nhất, mà ưu tiên sản phẩm còn hàng, khớp yêu cầu và có bằng chứng video minh họa.`,
  ];
  if (params.requirements.length > 0) {
    recommendationReasons.push(
      `${bestReq.product.name} khớp ${bestReq.matchedRequirements.length}/${params.requirements.length} yêu cầu đã chọn.`
    );
  }
  if (params.budgetLimitVnd !== null) {
    recommendationReasons.push(
      bestBudget.isWithinBudget
        ? `${bestBudget.product.name} nằm trong ngân sách ${params.budgetLimitVnd.toLocaleString('vi-VN')} ₫.`
        : `Tất cả sản phẩm đang so sánh đều vượt mức ngân sách ${params.budgetLimitVnd.toLocaleString('vi-VN')} ₫; ${bestBudget.product.name} là lựa chọn gần ngân sách nhất.`
    );
  }

  return {
    rows,
    decision: {
      isCrossCategory,
      alignedAttributes,
      bestForRequirements: isCrossCategory
        ? null
        : {
            productId: bestReq.product.id,
            productName: bestReq.product.name,
            reason:
              params.requirements.length > 0
                ? `Khớp ${bestReq.matchedRequirements.length}/${params.requirements.length} tiêu chí và có ${bestReq.evidenceMarkers.length} mốc bằng chứng video.`
                : `Còn hàng, có ${bestReq.evidenceMarkers.length} mốc bằng chứng video và mức giá hợp lý.`,
          },
      bestForBudget: {
        productId: bestBudget.product.id,
        productName: bestBudget.product.name,
        reason: `Mức giá ${Number(bestBudget.product.price_amount).toLocaleString('vi-VN')} ₫ (${bestBudget.budgetFitLabel}).`,
      },
      tradeOffs,
      missingInformation,
      recommendationReasons,
    },
  };
}
