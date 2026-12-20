// ============================================================
// STAGE 5: REPRODUCIBLE BENCHMARK & PERFORMANCE SUITE (V6.1/V7)
// Evaluates 30 synthetic recommendation scenarios + 12 Ask QA cases:
// - Baselines (A: Catalog Order, B: Category+Budget)
// - Models C (Hybrid V3) & D (TrustLens + FairFeed V4)
// - Ablations of Model D (-Evidence, -Diversity)
// - Player pool allocation & recommendation micro-benchmarks
// ============================================================

import evalDataset from './eval-dataset-v1.json';
import {
  DEFAULT_FAIRFEED,
  computeRecommendations,
  type VideoSignal,
} from '../recommendation-engine';
import { MOCK_PRODUCTS } from '../mocks/catalog';
import { getProductEvidenceBreakdown } from '../evidence/evidence-repository';
import { answerThisMoment } from '../ask-this-moment';
import { allocatePlayerSlots } from '../video/playback-coordinator';

export interface RecommendationScenarioSpec {
  id: string;
  name: string;
  consentGranted: boolean;
  preferredCategoryIds: string[];
  budgetLimitVnd: number | null;
  mustHaveRequirements: string[];
  signals: VideoSignal[];
  relevantProductIds: string[];
}

export interface GroundedQaScenarioSpec {
  id: string;
  videoId: string;
  currentTimeSec: number;
  question: string;
  mediaVersion: string;
  isFallbackActive: boolean;
  isTechnicalFixture: boolean;
  expectedStatus: 'grounded' | 'insufficient';
  expectedClaimIds: string[];
}

export interface BenchmarkModelMetrics {
  id:
    | 'baseline_a'
    | 'baseline_b'
    | 'model_c'
    | 'model_d'
    | 'ablation_no_evidence'
    | 'ablation_no_diversity';
  name: string;
  k: number;
  precisionAtK: number;
  recallAtK: number;
  ndcgAtK: number;
  catalogCoverage: number;
  intraListDiversity: number;
  budgetViolationRate: number;
  catalogUnsupportedRate: number;
  visualEvidenceCoverageRate: number;
}

export interface GroundedQaMetrics {
  totalCases: number;
  statusAccuracy: number;
  citationPrecision: number;
  citationRecall: number;
  abstentionCorrectRate: number;
  technicalVisualDownrankCount: number;
}

export interface EnginePerfBenchmark {
  recRuns: number;
  recTotalMs: number;
  recMeanMs: number;
  swipeSteps: number;
  swipeTotalMs: number;
  maxAllocatedPlayerSlots: number;
}

export interface FullV61BenchmarkReport {
  datasetVersion: string;
  syntheticNotice: string;
  catalogTotalCount: number;
  catalogInStockCount: number;
  scenarioCount: number;
  topK: number;
  models: BenchmarkModelMetrics[];
  qaMetrics: GroundedQaMetrics;
  perf: EnginePerfBenchmark;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function calcNdcgAtK(recommendedIds: string[], relevantIds: string[], k: number): number {
  const top = recommendedIds.slice(0, k);
  const relSet = new Set(relevantIds);
  let dcg = 0;
  for (let i = 0; i < top.length; i += 1) {
    if (relSet.has(top[i])) dcg += 1 / Math.log2(i + 2);
  }
  let idcg = 0;
  for (let i = 0; i < Math.min(k, relevantIds.length); i += 1) {
    idcg += 1 / Math.log2(i + 2);
  }
  return idcg > 0 ? dcg / idcg : 0;
}

function scoreRankedLists(params: {
  id: BenchmarkModelMetrics['id'];
  name: string;
  k: number;
  scenarios: RecommendationScenarioSpec[];
  lists: string[][];
}): BenchmarkModelMetrics {
  const inStock = MOCK_PRODUCTS.filter((p) => p.in_stock);
  const uniqueRecIds = new Set<string>();
  let sumPrecision = 0;
  let sumRecall = 0;
  let sumNdcg = 0;
  let sumDiversity = 0;
  let constrainedItems = 0;
  let budgetViolations = 0;
  let totalItems = 0;
  let noSupportedEvidenceCount = 0;
  let visualSupportedItems = 0;

  params.scenarios.forEach((sc, idx) => {
    const top = (params.lists[idx] ?? []).slice(0, params.k);
    const relSet = new Set(sc.relevantProductIds);
    const hits = top.filter((pid) => relSet.has(pid)).length;
    sumPrecision += hits / params.k;
    sumRecall += sc.relevantProductIds.length > 0 ? hits / sc.relevantProductIds.length : 0;
    sumNdcg += calcNdcgAtK(top, sc.relevantProductIds, params.k);

    const catSet = new Set<string>();
    for (const pid of top) {
      uniqueRecIds.add(pid);
      totalItems += 1;
      const prod = inStock.find((p) => p.id === pid);
      if (prod) {
        catSet.add(prod.category_id);
        if (sc.budgetLimitVnd !== null) {
          constrainedItems += 1;
          if (Number(prod.price_amount) > sc.budgetLimitVnd) {
            budgetViolations += 1;
          }
        }
      }
      const ev = getProductEvidenceBreakdown(pid);
      if (ev.visualSupportedCount === 0 && ev.catalogSupportedCount === 0) {
        noSupportedEvidenceCount += 1;
      }
      if (ev.visualSupportedCount > 0) {
        visualSupportedItems += 1;
      }
    }
    sumDiversity += catSet.size / Math.max(1, top.length);
  });

  const n = Math.max(1, params.scenarios.length);
  return {
    id: params.id,
    name: params.name,
    k: params.k,
    precisionAtK: round3(sumPrecision / n),
    recallAtK: round3(sumRecall / n),
    ndcgAtK: round3(sumNdcg / n),
    catalogCoverage: round3(inStock.length > 0 ? uniqueRecIds.size / inStock.length : 0),
    intraListDiversity: round3(sumDiversity / n),
    budgetViolationRate: constrainedItems > 0 ? round3(budgetViolations / constrainedItems) : 0,
    catalogUnsupportedRate: totalItems > 0 ? round3(noSupportedEvidenceCount / totalItems) : 0,
    visualEvidenceCoverageRate: totalItems > 0 ? round3(visualSupportedItems / totalItems) : 0,
  };
}

export function evaluateGroundedQa(
  cases: GroundedQaScenarioSpec[]
): GroundedQaMetrics {
  let statusMatches = 0;
  let totalExpectedCitations = 0;
  let totalPredictedCitations = 0;
  let matchedCitations = 0;
  let expectedAbstentions = 0;
  let correctAbstentions = 0;
  let technicalVisualDownrankCount = 0;

  for (const qc of cases) {
    const res = answerThisMoment({
      videoId: qc.videoId,
      currentTimeSec: qc.currentTimeSec,
      question: qc.question,
      mediaVersion: qc.mediaVersion,
      isFallbackActive: qc.isFallbackActive,
      isTechnicalFixture: qc.isTechnicalFixture,
    });

    if (res.status === qc.expectedStatus) statusMatches += 1;
    if (qc.expectedStatus === 'insufficient') {
      expectedAbstentions += 1;
      if (res.status === 'insufficient' && res.citations.length === 0) {
        correctAbstentions += 1;
      }
    }

    const predIds = res.citations.map((c) => c.claim.id);
    const expSet = new Set(qc.expectedClaimIds);
    totalExpectedCitations += qc.expectedClaimIds.length;
    totalPredictedCitations += predIds.length;
    matchedCitations += predIds.filter((id) => expSet.has(id)).length;

    for (const cit of res.citations) {
      if (cit.claim.sourceType === 'visual_demo' && cit.claim.verificationStatus !== 'supported') {
        technicalVisualDownrankCount += 1;
      }
    }
  }

  return {
    totalCases: cases.length,
    statusAccuracy: cases.length > 0 ? round3(statusMatches / cases.length) : 0,
    citationPrecision:
      totalPredictedCitations > 0 ? round3(matchedCitations / totalPredictedCitations) : 1,
    citationRecall:
      totalExpectedCitations > 0 ? round3(matchedCitations / totalExpectedCitations) : 1,
    abstentionCorrectRate:
      expectedAbstentions > 0 ? round3(correctAbstentions / expectedAbstentions) : 1,
    technicalVisualDownrankCount,
  };
}

export function measureEnginePerfBenchmark(): EnginePerfBenchmark {
  const recRuns = 500;
  const sig: VideoSignal = {
    videoId: 'vid-01',
    categoryIds: ['cat-01'],
    productIds: ['prod-01'],
    watchSeconds: 10,
    durationSeconds: 10,
    completed: true,
    skipped: false,
    liked: true,
    productClickedIds: ['prod-01'],
  };

  const t0 = performance.now();
  for (let i = 0; i < recRuns; i += 1) {
    computeRecommendations({
      signals: [sig],
      consentGranted: true,
      preferredCategoryIds: ['cat-01', 'cat-02'],
      budgetLimitVnd: 600000,
      mustHaveRequirements: ['long_battery'],
      limit: 5,
    });
  }
  const recTotalMs = round3(performance.now() - t0);

  const swipeSteps = 200;
  const videoIds = ['vid-01', 'vid-02', 'vid-03', 'vid-04', 'vid-05', 'vid-06'];
  let maxSlots = 0;
  const t1 = performance.now();
  for (let s = 0; s < swipeSteps; s += 1) {
    const slots = allocatePlayerSlots({
      videoIds,
      activeVideoId: videoIds[s % videoIds.length],
      activeReadyForPreload: true,
      isScreenFocused: true,
      appStateActive: true,
    });
    if (slots.allocatedVideoIds.length > maxSlots) maxSlots = slots.allocatedVideoIds.length;
  }
  const swipeTotalMs = round3(performance.now() - t1);

  return {
    recRuns,
    recTotalMs,
    recMeanMs: round3(recTotalMs / recRuns),
    swipeSteps,
    swipeTotalMs,
    maxAllocatedPlayerSlots: maxSlots,
  };
}

export function runFullV61Benchmark(topK = 4): FullV61BenchmarkReport {
  const scenarios = evalDataset.recommendationScenarios as RecommendationScenarioSpec[];
  const qaCases = evalDataset.groundedQaScenarios as GroundedQaScenarioSpec[];
  const inStock = MOCK_PRODUCTS.filter((p) => p.in_stock);
  const catalogOrder = inStock.map((p) => p.id);

  const aLists = scenarios.map(() => catalogOrder.slice(0, topK));

  const bLists = scenarios.map((sc) => {
    const filtered = inStock.filter((p) => {
      if (sc.preferredCategoryIds.length > 0 && !sc.preferredCategoryIds.includes(p.category_id)) {
        return false;
      }
      if (sc.budgetLimitVnd !== null && Number(p.price_amount) > sc.budgetLimitVnd) {
        return false;
      }
      return true;
    });
    const rest = inStock.filter((p) => !filtered.includes(p));
    return [...filtered, ...rest].slice(0, topK).map((p) => p.id);
  });

  const runModel = (
    overrideFf?: Partial<typeof DEFAULT_FAIRFEED>,
    strictBudgetFilter = false
  ): string[][] =>
    scenarios.map((sc) =>
      computeRecommendations({
        signals: sc.signals,
        consentGranted: sc.consentGranted,
        preferredCategoryIds: sc.preferredCategoryIds,
        budgetLimitVnd: sc.budgetLimitVnd,
        strictBudgetFilter,
        mustHaveRequirements: sc.mustHaveRequirements,
        fairFeed: overrideFf ? { ...DEFAULT_FAIRFEED, ...overrideFf } : DEFAULT_FAIRFEED,
        limit: topK,
      }).map((r) => r.product.id)
    );

  const cLists = runModel({ evidenceQuality: 0, discoveryDiversity: 1.0, repetitionAvoidance: 0 });
  const dLists = runModel(
    { evidenceQuality: 1.5, priceSuitability: 1.4, discoveryDiversity: 1.3, repetitionAvoidance: 1.2 },
    true
  );
  const ablNoEvLists = runModel(
    { evidenceQuality: 0, priceSuitability: 1.4, discoveryDiversity: 1.3, repetitionAvoidance: 1.2 },
    true
  );
  const ablNoDivLists = runModel(
    { evidenceQuality: 1.5, priceSuitability: 1.4, discoveryDiversity: 1.0, repetitionAvoidance: 0 },
    true
  );

  const models: BenchmarkModelMetrics[] = [
    scoreRankedLists({ id: 'baseline_a', name: 'Baseline A: Thứ tự Catalog', k: topK, scenarios, lists: aLists }),
    scoreRankedLists({ id: 'baseline_b', name: 'Baseline B: Khớp Danh mục + Giá', k: topK, scenarios, lists: bLists }),
    scoreRankedLists({ id: 'model_c', name: 'Model C: Hybrid V3 (Video + Soft Budget)', k: topK, scenarios, lists: cLists }),
    scoreRankedLists({ id: 'model_d', name: 'Model D: TrustLens + FairFeed V4 (Strict Cap)', k: topK, scenarios, lists: dLists }),
    scoreRankedLists({ id: 'ablation_no_evidence', name: 'Ablation D1: Tắt Trọng số Bằng chứng', k: topK, scenarios, lists: ablNoEvLists }),
    scoreRankedLists({ id: 'ablation_no_diversity', name: 'Ablation D2: Tắt Đa dạng FairFeed', k: topK, scenarios, lists: ablNoDivLists }),
  ];

  return {
    datasetVersion: evalDataset.version,
    syntheticNotice: evalDataset.syntheticNotice,
    catalogTotalCount: MOCK_PRODUCTS.length,
    catalogInStockCount: inStock.length,
    scenarioCount: scenarios.length,
    topK,
    models,
    qaMetrics: evaluateGroundedQa(qaCases),
    perf: measureEnginePerfBenchmark(),
  };
}

export function formatBenchmarkAsCsv(report: FullV61BenchmarkReport): string {
  const header = [
    'model_id',
    'model_name',
    'k',
    'precision_at_k',
    'recall_at_k',
    'ndcg_at_k',
    'catalog_coverage',
    'intra_list_diversity',
    'budget_violation_rate',
    'catalog_unsupported_rate',
    'visual_evidence_coverage_rate',
  ].join(',');

  const rows = report.models.map((m) =>
    [
      m.id,
      `"${m.name.replace(/"/g, '""')}"`,
      m.k,
      m.precisionAtK.toFixed(3),
      m.recallAtK.toFixed(3),
      m.ndcgAtK.toFixed(3),
      m.catalogCoverage.toFixed(3),
      m.intraListDiversity.toFixed(3),
      m.budgetViolationRate.toFixed(3),
      m.catalogUnsupportedRate.toFixed(3),
      m.visualEvidenceCoverageRate.toFixed(3),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}
