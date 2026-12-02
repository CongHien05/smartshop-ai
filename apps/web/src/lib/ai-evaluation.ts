// ============================================================
// SMARTSHOP AI V3 — OFFLINE AI EVALUATION HARNESS
// Reproducible synthetic evaluation comparing:
//   Baseline A: Popularity-based ranking
//   Baseline B: Category-based ranking
//   Model C: Explainable hybrid ranking (V3 engine)
// All metrics are computed dynamically from the algorithms.
// ============================================================

import { MOCK_PRODUCTS, MOCK_VIDEO_CARDS } from './mocks/index';
import type { ProductDetail } from './types';
import {
  computeExplainableRecommendations,
  DEFAULT_RANKING_WEIGHTS,
  DEFAULT_FAIRFEED_CONTROLS,
  type RankingWeights,
  type VideoSignal,
  type RecommendedProductItem,
} from './recommendation-demo-engine';
import {
  MOCK_TRUSTLENS_CLAIMS,
  getTrustLensClaimsForProduct,
} from './trustlens-claims';

export const EVALUATION_CONFIG = {
  seed: 2026,
  topK: 4,
  datasetName: 'SmartShop-Demo-Catalog-v1',
  catalogSize: MOCK_PRODUCTS.length,
  inStockSize: MOCK_PRODUCTS.filter((p) => p.in_stock).length,
};

export interface EvaluationScenario {
  id: string;
  title: string;
  description: string;
  isColdStart: boolean;
  consentGranted: boolean;
  preferredCategoryIds: string[];
  budgetLimitVnd: number | null;
  mustHaveRequirements: string[];
  signals: VideoSignal[];
  relevantProductIds: string[]; // Ground-truth relevance labels for synthetic benchmark
}

export const EVALUATION_SCENARIOS: EvaluationScenario[] = [
  {
    id: 'sc-cold-start',
    title: '1. Người dùng mới (chưa có lịch sử)',
    description: 'Chưa xem video, chưa chọn danh mục, chưa đặt ngân sách.',
    isColdStart: true,
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
    mustHaveRequirements: [],
    signals: [],
    relevantProductIds: ['prod-01', 'prod-02', 'prod-03', 'prod-04'],
  },
  {
    id: 'sc-fashion',
    title: '2. Người dùng thích Thời trang',
    description: 'Đã chọn danh mục Thời trang và xem hết video outfit (vid-02), click sản phẩm áo thun.',
    isColdStart: false,
    consentGranted: true,
    preferredCategoryIds: ['cat-02'],
    budgetLimitVnd: null,
    mustHaveRequirements: ['sports_ready'],
    signals: [
      {
        videoId: 'vid-02',
        categoryIds: ['cat-02'],
        productIds: ['prod-02', 'prod-11'],
        watchSeconds: 32,
        durationSeconds: 32,
        completed: true,
        skipped: false,
        liked: true,
        productClickedIds: ['prod-02'],
        updatedAt: 1000,
      },
    ],
    relevantProductIds: ['prod-02', 'prod-11', 'prod-04'],
  },
  {
    id: 'sc-electronics',
    title: '3. Người dùng thích Điện tử',
    description: 'Xem hết video tai nghe (vid-01) và thích video loa mini (vid-06).',
    isColdStart: false,
    consentGranted: true,
    preferredCategoryIds: ['cat-01'],
    budgetLimitVnd: null,
    mustHaveRequirements: ['waterproof'],
    signals: [
      {
        videoId: 'vid-01',
        categoryIds: ['cat-01'],
        productIds: ['prod-01'],
        watchSeconds: 45,
        durationSeconds: 45,
        completed: true,
        skipped: false,
        liked: false,
        productClickedIds: ['prod-01'],
        updatedAt: 1000,
      },
      {
        videoId: 'vid-06',
        categoryIds: ['cat-01'],
        productIds: ['prod-09'],
        watchSeconds: 20,
        durationSeconds: 28,
        completed: false,
        skipped: false,
        liked: true,
        productClickedIds: [],
        updatedAt: 2000,
      },
    ],
    relevantProductIds: ['prod-01', 'prod-09', 'prod-03'],
  },
  {
    id: 'sc-budget',
    title: '4. Người dùng có giới hạn ngân sách (≤ 300.000 ₫)',
    description: 'Cần sản phẩm giá ≤ 300k, ưu tiên nhẹ và chống nước/pin tốt.',
    isColdStart: false,
    consentGranted: true,
    preferredCategoryIds: [],
    budgetLimitVnd: 300000,
    mustHaveRequirements: ['lightweight'],
    signals: [
      {
        videoId: 'vid-05',
        categoryIds: ['cat-04'],
        productIds: ['prod-06'],
        watchSeconds: 30,
        durationSeconds: 48,
        completed: false,
        skipped: false,
        liked: true,
        productClickedIds: ['prod-06'],
        updatedAt: 1000,
      },
    ],
    relevantProductIds: ['prod-06', 'prod-09', 'prod-10', 'prod-02', 'prod-11'],
  },
  {
    id: 'sc-mixed',
    title: '5. Người dùng sở thích đa dạng (Điện tử + Nhà cửa)',
    description: 'Quan tâm Điện tử & Nhà cửa, lướt bỏ qua video giày (vid-04 < 2s).',
    isColdStart: false,
    consentGranted: true,
    preferredCategoryIds: ['cat-01', 'cat-04'],
    budgetLimitVnd: 600000,
    mustHaveRequirements: ['work_study'],
    signals: [
      {
        videoId: 'vid-04',
        categoryIds: ['cat-02'],
        productIds: ['prod-04'],
        watchSeconds: 1.5,
        durationSeconds: 55,
        completed: false,
        skipped: true,
        liked: false,
        productClickedIds: [],
        updatedAt: 1000,
      },
      {
        videoId: 'vid-05',
        categoryIds: ['cat-04'],
        productIds: ['prod-06'],
        watchSeconds: 48,
        durationSeconds: 48,
        completed: true,
        skipped: false,
        liked: false,
        productClickedIds: ['prod-06'],
        updatedAt: 2000,
      },
    ],
    relevantProductIds: ['prod-06', 'prod-01', 'prod-09'],
  },
];

// ---- Deterministic Popularity Order (Baseline A) ----
const STATIC_POPULARITY_ORDER = [
  'prod-01',
  'prod-02',
  'prod-03',
  'prod-04',
  'prod-05',
  'prod-06',
  'prod-08',
  'prod-09',
  'prod-10',
  'prod-11',
  'prod-12',
];

export function rankBaselinePopularity(
  catalog: ProductDetail[] = MOCK_PRODUCTS,
  k = 4
): string[] {
  const inStockIds = new Set(catalog.filter((p) => p.in_stock).map((p) => p.id));
  return STATIC_POPULARITY_ORDER.filter((id) => inStockIds.has(id)).slice(0, k);
}

export function rankBaselineCategory(
  scenario: EvaluationScenario,
  catalog: ProductDetail[] = MOCK_PRODUCTS,
  k = 4
): string[] {
  const inStock = catalog.filter((p) => p.in_stock);
  if (scenario.preferredCategoryIds.length === 0) {
    return rankBaselinePopularity(catalog, k);
  }
  const preferred = inStock
    .filter((p) => scenario.preferredCategoryIds.includes(p.category_id))
    .map((p) => p.id);
  const rest = STATIC_POPULARITY_ORDER.filter(
    (id) => !preferred.includes(id) && inStock.some((p) => p.id === id)
  );
  return [...preferred, ...rest].slice(0, k);
}

// ---- Metrics ----

export function computePrecisionAtK(
  recommendedIds: string[],
  relevantIds: string[],
  k: number
): number {
  if (k <= 0) return 0;
  const top = recommendedIds.slice(0, k);
  const relSet = new Set(relevantIds);
  const hits = top.filter((id) => relSet.has(id)).length;
  return hits / k;
}

export function computeNdcgAtK(
  recommendedIds: string[],
  relevantIds: string[],
  k: number
): number {
  if (k <= 0 || relevantIds.length === 0) return 0;
  const top = recommendedIds.slice(0, k);
  const relSet = new Set(relevantIds);

  let dcg = 0;
  for (let i = 0; i < top.length; i++) {
    if (relSet.has(top[i])) {
      dcg += 1 / Math.log2(i + 2);
    }
  }

  const idealHits = Math.min(k, relevantIds.length);
  let idcg = 0;
  for (let i = 0; i < idealHits; i++) {
    idcg += 1 / Math.log2(i + 2);
  }

  return idcg > 0 ? dcg / idcg : 0;
}

export function computeCatalogCoverage(
  recommendedLists: string[][],
  totalInStockCatalog: number
): number {
  if (totalInStockCatalog <= 0) return 0;
  const uniqueRecommended = new Set<string>();
  for (const list of recommendedLists) {
    for (const id of list) uniqueRecommended.add(id);
  }
  return uniqueRecommended.size / totalInStockCatalog;
}

export function computeCategoryDiversity(
  recommendedIds: string[],
  catalog: ProductDetail[] = MOCK_PRODUCTS
): number {
  if (recommendedIds.length === 0) return 0;
  const cats = new Set<string>();
  for (const id of recommendedIds) {
    const p = catalog.find((item) => item.id === id);
    if (p) cats.add(p.category_id);
  }
  return cats.size / recommendedIds.length;
}

// ---- Full Benchmark Runner ----

export interface ModelEvaluationSummary {
  modelId: 'baseline_a' | 'baseline_b' | 'model_c' | 'model_d_v4';
  modelName: string;
  avgPrecisionAtK: number;
  avgNdcgAtK: number;
  catalogCoverage: number;
  avgDiversity: number;
  coldStartPrecision: number;
  unsupportedAnswerRate: number;
  budgetViolationRate: number;
  avgLatencyMs: number;
}

export interface TrustLensEvidenceQualityReport {
  totalClaims: number;
  evidenceRetrievalAccuracy: number;
  timestampLocalizationQuality: number;
}

export function computeTrustLensEvidenceQuality(): TrustLensEvidenceQualityReport {
  const totalClaims = MOCK_TRUSTLENS_CLAIMS.length;
  if (totalClaims === 0) {
    return {
      totalClaims: 0,
      evidenceRetrievalAccuracy: 0,
      timestampLocalizationQuality: 0,
    };
  }

  let validRetrieval = 0;
  let validTimestamps = 0;
  for (const claim of MOCK_TRUSTLENS_CLAIMS) {
    const vid = MOCK_VIDEO_CARDS.find((v) => v.id === claim.videoId);
    const prod = MOCK_PRODUCTS.find((p) => p.id === claim.productId);
    if (vid && prod) {
      validRetrieval += 1;
    }
    const maxSec = vid?.duration_ms ? vid.duration_ms / 1000 : 60;
    if (claim.timestampSeconds >= 0 && claim.timestampSeconds <= maxSec) {
      validTimestamps += 1;
    }
  }

  return {
    totalClaims,
    evidenceRetrievalAccuracy: Math.round((validRetrieval / totalClaims) * 1000) / 1000,
    timestampLocalizationQuality: Math.round((validTimestamps / totalClaims) * 1000) / 1000,
  };
}

function computeUnsupportedRate(lists: string[][]): number {
  let total = 0;
  let unsupported = 0;
  for (const ids of lists) {
    for (const id of ids) {
      total += 1;
      const claims = getTrustLensClaimsForProduct(id);
      if (!claims.some((c) => c.verificationStatus === 'supported')) {
        unsupported += 1;
      }
    }
  }
  return total > 0 ? Math.round((unsupported / total) * 1000) / 1000 : 0;
}

function computeBudgetViolationRate(lists: string[][]): number {
  let constrainedItems = 0;
  let violations = 0;
  for (let i = 0; i < EVALUATION_SCENARIOS.length; i++) {
    const budget = EVALUATION_SCENARIOS[i].budgetLimitVnd;
    if (budget === null) continue;
    for (const id of lists[i] ?? []) {
      const p = MOCK_PRODUCTS.find((prod) => prod.id === id);
      if (!p) continue;
      constrainedItems += 1;
      if (Number(p.price_amount) > budget) {
        violations += 1;
      }
    }
  }
  return constrainedItems > 0 ? Math.round((violations / constrainedItems) * 1000) / 1000 : 0;
}

export interface ScenarioRunDetail {
  scenario: EvaluationScenario;
  baselineAIds: string[];
  baselineBIds: string[];
  modelCResults: RecommendedProductItem[];
  metrics: {
    baselineAPrecision: number;
    baselineBPrecision: number;
    modelCPrecision: number;
    baselineANdcg: number;
    baselineBNdcg: number;
    modelCNdcg: number;
  };
}

export function runEvaluationBenchmark(
  k = EVALUATION_CONFIG.topK,
  customWeights: RankingWeights = DEFAULT_RANKING_WEIGHTS
): {
  summaries: ModelEvaluationSummary[];
  scenarioDetails: ScenarioRunDetail[];
} {
  const inStockCount = MOCK_PRODUCTS.filter((p) => p.in_stock).length;

  const aLists: string[][] = [];
  const bLists: string[][] = [];
  const cLists: string[][] = [];
  const dLists: string[][] = [];

  const aLatencies: number[] = [];
  const bLatencies: number[] = [];
  const cLatencies: number[] = [];
  const dLatencies: number[] = [];

  const scenarioDetails: ScenarioRunDetail[] = [];

  for (const sc of EVALUATION_SCENARIOS) {
    const t0 = performance.now();
    const aIds = rankBaselinePopularity(MOCK_PRODUCTS, k);
    const t1 = performance.now();
    aLatencies.push(t1 - t0);
    aLists.push(aIds);

    const t2 = performance.now();
    const bIds = rankBaselineCategory(sc, MOCK_PRODUCTS, k);
    const t3 = performance.now();
    bLatencies.push(t3 - t2);
    bLists.push(bIds);

    const t4 = performance.now();
    const cResults = computeExplainableRecommendations({
      signals: sc.signals,
      consentGranted: sc.consentGranted,
      preferredCategoryIds: sc.preferredCategoryIds,
      budgetLimitVnd: sc.budgetLimitVnd,
      mustHaveRequirements: sc.mustHaveRequirements,
      weights: customWeights,
      limit: k,
    });
    const t5 = performance.now();
    cLatencies.push(t5 - t4);
    const cIds = cResults.map((r) => r.product.id);
    cLists.push(cIds);

    const t6 = performance.now();
    const dResults = computeExplainableRecommendations({
      signals: sc.signals,
      consentGranted: sc.consentGranted,
      preferredCategoryIds: sc.preferredCategoryIds,
      budgetLimitVnd: sc.budgetLimitVnd,
      mustHaveRequirements: sc.mustHaveRequirements,
      weights: customWeights,
      fairFeed: {
        ...DEFAULT_FAIRFEED_CONTROLS,
        evidenceQuality: 1.5,
        priceSuitability: 1.4,
      },
      limit: k,
    });
    const t7 = performance.now();
    dLatencies.push(t7 - t6);
    dLists.push(dResults.map((r) => r.product.id));

    scenarioDetails.push({
      scenario: sc,
      baselineAIds: aIds,
      baselineBIds: bIds,
      modelCResults: cResults,
      metrics: {
        baselineAPrecision: computePrecisionAtK(aIds, sc.relevantProductIds, k),
        baselineBPrecision: computePrecisionAtK(bIds, sc.relevantProductIds, k),
        modelCPrecision: computePrecisionAtK(cIds, sc.relevantProductIds, k),
        baselineANdcg: computeNdcgAtK(aIds, sc.relevantProductIds, k),
        baselineBNdcg: computeNdcgAtK(bIds, sc.relevantProductIds, k),
        modelCNdcg: computeNdcgAtK(cIds, sc.relevantProductIds, k),
      },
    });
  }

  const avg = (nums: number[]) =>
    nums.length > 0 ? nums.reduce((s, n) => s + n, 0) / nums.length : 0;

  const coldStartIdx = EVALUATION_SCENARIOS.findIndex((s) => s.isColdStart);

  const buildSummary = (
    modelId: ModelEvaluationSummary['modelId'],
    modelName: string,
    lists: string[][],
    latencies: number[]
  ): ModelEvaluationSummary => {
    const precisions = lists.map((ids, i) =>
      computePrecisionAtK(ids, EVALUATION_SCENARIOS[i].relevantProductIds, k)
    );
    const ndcgs = lists.map((ids, i) =>
      computeNdcgAtK(ids, EVALUATION_SCENARIOS[i].relevantProductIds, k)
    );
    const diversities = lists.map((ids) => computeCategoryDiversity(ids, MOCK_PRODUCTS));

    return {
      modelId,
      modelName,
      avgPrecisionAtK: Math.round(avg(precisions) * 1000) / 1000,
      avgNdcgAtK: Math.round(avg(ndcgs) * 1000) / 1000,
      catalogCoverage: Math.round(computeCatalogCoverage(lists, inStockCount) * 1000) / 1000,
      avgDiversity: Math.round(avg(diversities) * 1000) / 1000,
      coldStartPrecision:
        coldStartIdx >= 0 ? Math.round(precisions[coldStartIdx] * 1000) / 1000 : 0,
      unsupportedAnswerRate: computeUnsupportedRate(lists),
      budgetViolationRate: computeBudgetViolationRate(lists),
      avgLatencyMs: Math.round(avg(latencies) * 1000) / 1000,
    };
  };

  return {
    summaries: [
      buildSummary('baseline_a', 'Baseline A: Popularity Ranking', aLists, aLatencies),
      buildSummary('baseline_b', 'Baseline B: Category Ranking', bLists, bLatencies),
      buildSummary('model_c', 'Model C: Explainable Hybrid (V3)', cLists, cLatencies),
      buildSummary('model_d_v4', 'Model D: TrustLens + FairFeed (V4)', dLists, dLatencies),
    ],
    scenarioDetails,
  };
}
