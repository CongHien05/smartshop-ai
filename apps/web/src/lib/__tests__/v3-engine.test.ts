import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeExplainableRecommendations,
  buildSmartDemoAiAnswer,
  DEFAULT_RANKING_WEIGHTS,
} from '../recommendation-demo-engine';
import {
  runEvaluationBenchmark,
  computePrecisionAtK,
  computeNdcgAtK,
  computeCatalogCoverage,
  computeCategoryDiversity,
} from '../ai-evaluation';
import { buildComparisonAnalysis } from '../comparison-helper';
import { getEvidenceForVideo, getEvidenceForProduct } from '../v3-fixtures';
import { MOCK_PRODUCTS } from '../mocks/index';

test('Recommendation engine is deterministic for identical inputs', () => {
  const ctx = {
    signals: [],
    consentGranted: false,
    preferredCategoryIds: ['cat-01'],
    budgetLimitVnd: 500000,
    mustHaveRequirements: ['waterproof'],
    limit: 4,
  };
  const r1 = computeExplainableRecommendations(ctx);
  const r2 = computeExplainableRecommendations(ctx);
  assert.deepEqual(
    r1.map((i) => ({ id: i.product.id, score: i.rawScore })),
    r2.map((i) => ({ id: i.product.id, score: i.rawScore }))
  );
});

test('Recommendation engine respects opt-in consent by ignoring video signals when consentGranted is false', () => {
  const withConsent = computeExplainableRecommendations({
    consentGranted: true,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
    signals: [
      {
        videoId: 'vid-05',
        categoryIds: ['cat-04'],
        productIds: ['prod-06'],
        watchSeconds: 48,
        durationSeconds: 48,
        completed: true,
        skipped: false,
        liked: true,
        productClickedIds: ['prod-06'],
        updatedAt: 1000,
      },
    ],
    limit: 4,
  });

  const withoutConsent = computeExplainableRecommendations({
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
    signals: [
      {
        videoId: 'vid-05',
        categoryIds: ['cat-04'],
        productIds: ['prod-06'],
        watchSeconds: 48,
        durationSeconds: 48,
        completed: true,
        skipped: false,
        liked: true,
        productClickedIds: ['prod-06'],
        updatedAt: 1000,
      },
    ],
    limit: 4,
  });

  assert.equal(withConsent[0].product.id, 'prod-06');
  assert.notEqual(withoutConsent[0].product.id, 'prod-06');
});

test('Recommendation engine handles empty catalog and cold-start gracefully', () => {
  const empty = computeExplainableRecommendations({
    catalog: [],
    signals: [],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
  });
  assert.equal(empty.length, 0);

  const coldStart = computeExplainableRecommendations({
    signals: [],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
    limit: 4,
  });
  assert.equal(coldStart.length, 4);
  assert.ok(coldStart[0].contributions.length > 0);
});

test('Budget constraint penalizes over-budget products and rewards within-budget products', () => {
  const recs = computeExplainableRecommendations({
    signals: [],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: 250000,
    limit: 6,
    weights: DEFAULT_RANKING_WEIGHTS,
  });
  const top = recs[0];
  assert.ok(Number(top.product.price_amount) <= 250000);
  assert.equal(top.budgetStatus, 'within');
});

test('Evaluation metrics compute accurate Precision@K, NDCG@K, Coverage and Diversity', () => {
  assert.equal(computePrecisionAtK(['p1', 'p2', 'p3', 'p4'], ['p1', 'p3'], 4), 0.5);
  assert.equal(computeNdcgAtK(['p1', 'p2'], ['p1', 'p2'], 2), 1);
  assert.equal(computeNdcgAtK(['p9', 'p8'], ['p1', 'p2'], 2), 0);
  assert.equal(computeCatalogCoverage([['p1', 'p2'], ['p2', 'p3']], 6), 0.5);

  const div = computeCategoryDiversity(['prod-01', 'prod-02', 'prod-06'], MOCK_PRODUCTS);
  assert.equal(div, 1);
});

test('Evaluation benchmark runs cleanly for all 4 models without NaN', () => {
  const { summaries, scenarioDetails } = runEvaluationBenchmark(4);
  assert.equal(summaries.length, 4);
  assert.equal(scenarioDetails.length, 5);
  for (const s of summaries) {
    assert.ok(!Number.isNaN(s.avgPrecisionAtK));
    assert.ok(!Number.isNaN(s.avgNdcgAtK));
    assert.ok(s.catalogCoverage > 0 && s.catalogCoverage <= 1);
  }
});

test('Comparison helper handles missing info and builds AI decision summary', () => {
  const { rows, decision } = buildComparisonAnalysis({
    productIds: ['prod-01', 'prod-09'],
    budgetLimitVnd: 350000,
    requirements: ['waterproof'],
  });
  assert.equal(rows.length, 2);
  assert.ok(decision.bestForBudget !== null);
  assert.equal(decision.bestForBudget?.productId, 'prod-09');
  assert.ok(decision.recommendationReasons.length > 0);
});

test('Video evidence fixtures return sorted markers for video and product', () => {
  const vidMarkers = getEvidenceForVideo('vid-01');
  assert.ok(vidMarkers.length >= 2);
  assert.ok(vidMarkers[0].timestampSeconds <= vidMarkers[1].timestampSeconds);

  const prodMarkers = getEvidenceForProduct('prod-01');
  assert.ok(prodMarkers.length >= 2);
});

test('Smart Demo AI chat parser filters by Vietnamese keyword and price limit', () => {
  const res = buildSmartDemoAiAnswer('Tai nghe dưới 500k');
  assert.equal(res.status, 'answered');
  assert.ok(res.products.length >= 1);
  assert.ok(res.products.every((p) => Number(p.price_amount) <= 500000));

  const emptyRes = buildSmartDemoAiAnswer('xyzkhongtontai123');
  assert.equal(emptyRes.status, 'no_match');
  assert.equal(emptyRes.products.length, 0);
});
