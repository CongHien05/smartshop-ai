// ============================================================
// SMARTSHOP AI V3 — DETERMINISTIC SMART PRODUCT COMPARISON
// Rule-based comparison across 2–4 products using verified
// catalog attributes, budget constraints, and video evidence.
// Missing attributes are explicitly marked "Chưa có thông tin".
// ============================================================

import type { Category, ProductDetail, Shop } from './types';
import { MOCK_PRODUCTS, MOCK_CATEGORIES, MOCK_SHOPS } from './mocks/index';
import { getEvidenceForProduct, type VideoEvidenceMarker } from './v3-fixtures';
import { confirmedRequirements, publicSpecs, sameProductType } from '../../../shared/shopping-tools';

export interface ComparedProductRow {
  product: ProductDetail;
  categoryName: string;
  shopName: string;
  brand: string;
  specsSummary: Array<{ key: string; value: string }>;
  evidenceMarkers: VideoEvidenceMarker[];
  matchedRequirements: string[];
  budgetFitLabel: string;
  isWithinBudget: boolean | null;
  missingFields: string[];
}

export interface ComparisonDecisionSummary {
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
  catalog?: { products: ProductDetail[]; categories: Category[]; shops: Shop[] };
}): {
  rows: ComparedProductRow[];
  decision: ComparisonDecisionSummary;
} {
  const uniqueIds = Array.from(new Set(params.productIds)).slice(0, 4);
  const catalog = params.catalog ??
    { products: MOCK_PRODUCTS, categories: MOCK_CATEGORIES, shops: MOCK_SHOPS };
  const products = uniqueIds
    .map((id) => catalog.products.find((p) => p.id === id))
    .filter((p): p is ProductDetail => Boolean(p));

  const rows: ComparedProductRow[] = products.map((product) => {
    const cat = catalog.categories.find((c) => c.id === product.category_id);
    const shop = catalog.shops.find((s) => s.id === product.shop_id);
    const attrs = product.attributes ?? {};
    const brandRaw = attrs['brand'];
    const brand = typeof brandRaw === 'string' && brandRaw.trim() ? brandRaw : 'Chưa có thông tin';

    const specsSummary = publicSpecs(attrs);
    const evidenceMarkers = params.catalog ? [] : getEvidenceForProduct(product.id);
    const matchedRequirements = confirmedRequirements(product, params.requirements);

    const price = Number(product.price_amount);
    let budgetFitLabel = 'Chưa đặt ngân sách';
    let isWithinBudget: boolean | null = null;
    if (params.budgetLimitVnd !== null && params.budgetLimitVnd > 0) {
      if (price <= params.budgetLimitVnd) {
        budgetFitLabel = 'Phù hợp ngân sách';
        isWithinBudget = true;
      } else {
        const diff = price - params.budgetLimitVnd;
        budgetFitLabel = `Vượt ${diff.toLocaleString('vi-VN')} ₫`;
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
      isWithinBudget,
      missingFields,
    };
  });

  // Build deterministic "AI-assisted decision"
  if (rows.length < 2) {
    return {
      rows,
      decision: {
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
    if (priceDiff > 0 && bestReq.matchedRequirements.length > bestBudget.matchedRequirements.length) {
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
  if (rows.some(r => !sameProductType(rows[0].product,r.product))) tradeOffs.push('Khác loại sản phẩm: chỉ đối chiếu giá, tồn kho, ngân sách và nhu cầu chung.');
  const distinctShops = new Set(rows.map((r) => r.product.shop_id));
  if (distinctShops.size > 1) {
    tradeOffs.push(
      'Các sản phẩm thuộc nhiều cửa hàng khác nhau — theo quy định hệ thống, mỗi đơn thanh toán thuộc một cửa hàng.'
    );
  }
  if (tradeOffs.length === 0) {
    tradeOffs.push('Xem giá và thông số công bố để cân nhắc lựa chọn.');
  }

  // 4. Missing information
  const missingInformation = rows
    .filter((r) => r.missingFields.length > 0)
    .map((r) => `${r.product.name}: thiếu ${r.missingFields.join(', ')}.`);

  // 5. Reasons
  const recommendationReasons: string[] = [
    `Phân tích ưu tiên sản phẩm còn hàng và các tiêu chí đã chọn.`,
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
      bestForRequirements: params.requirements.length > 0 && bestReq.matchedRequirements.length > 0 ? {
        productId: bestReq.product.id,
        productName: bestReq.product.name,
        reason: `Khớp ${bestReq.matchedRequirements.length}/${params.requirements.length} tiêu chí theo thông tin công bố.`,
      } : null,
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
