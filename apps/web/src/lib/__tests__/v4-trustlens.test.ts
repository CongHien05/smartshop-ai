import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getTrustLensClaimsForVideo,
  getTrustLensClaimsForProduct,
  getProductEvidenceQualityScore,
} from '../trustlens-claims';
import { planShoppingMission } from '../intent-pilot';
import {
  computeExplainableRecommendations,
  DEFAULT_FAIRFEED_CONTROLS,
} from '../recommendation-demo-engine';
import {
  runEvaluationBenchmark,
  computeTrustLensEvidenceQuality,
} from '../ai-evaluation';

test('TrustLens claims distinguish supported, contradicted, insufficient, and not_evaluated statuses', () => {
  const vid01Claims = getTrustLensClaimsForVideo('vid-01');
  assert.ok(vid01Claims.some((c) => c.verificationStatus === 'supported'));
  assert.ok(vid01Claims.some((c) => c.verificationStatus === 'insufficient'));

  const vid03Claims = getTrustLensClaimsForVideo('vid-03');
  assert.ok(vid03Claims.some((c) => c.verificationStatus === 'contradicted'));

  const prod09Claims = getTrustLensClaimsForProduct('prod-09');
  assert.ok(prod09Claims.some((c) => c.verificationStatus === 'not_evaluated'));
});

test('IntentPilot grounds mission in catalog, reports missing items truthfully, and groups by Seller', () => {
  const plan = planShoppingMission({
    missionText: 'Tôi có 2 triệu đồng, muốn mua tai nghe, webcam và đèn phục vụ học online.',
    budgetVnd: null,
    requiredCategoryIds: [],
    mustHaveRequirements: ['work_study'],
    optionalRequirements: [],
  });

  assert.equal(plan.parsedBudgetVnd, 2000000);
  assert.ok(plan.selectedItems.some((i) => i.product.id === 'prod-01'));
  assert.ok(plan.selectedItems.some((i) => i.product.id === 'prod-06'));
  // Webcam is not in MOCK_PRODUCTS, so IntentPilot must report it honestly
  assert.ok(plan.unfulfilledNeeds.some((w) => w.toLowerCase().includes('webcam')));
  assert.ok(plan.sellerGroups.length >= 1);
});

test('FairFeed controls deterministically alter rankings when evidenceQuality or priceSuitability changes', () => {
  const baseline = computeExplainableRecommendations({
    signals: [],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: 500000,
    fairFeed: { ...DEFAULT_FAIRFEED_CONTROLS, evidenceQuality: 0, priceSuitability: 1 },
    limit: 6,
  });

  const evidenceHeavy = computeExplainableRecommendations({
    signals: [],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: 500000,
    fairFeed: { ...DEFAULT_FAIRFEED_CONTROLS, evidenceQuality: 2.0, priceSuitability: 0 },
    limit: 6,
  });

  assert.ok(getProductEvidenceQualityScore('prod-01') > 0);
  assert.notDeepEqual(
    baseline.map((i) => i.rawScore),
    evidenceHeavy.map((i) => i.rawScore)
  );
});

test('Research Validation V4 computes 4 models and evidence quality metrics', () => {
  const ev = computeTrustLensEvidenceQuality();
  assert.ok(ev.totalClaims >= 8);
  assert.equal(ev.evidenceRetrievalAccuracy, 1);
  assert.equal(ev.timestampLocalizationQuality, 1);

  const { summaries } = runEvaluationBenchmark(4);
  assert.equal(summaries.length, 4);
  const v4 = summaries.find((s) => s.modelId === 'model_d_v4');
  assert.ok(v4 !== undefined);
  assert.ok(v4.unsupportedAnswerRate >= 0 && v4.unsupportedAnswerRate <= 1);
  assert.ok(v4.budgetViolationRate >= 0 && v4.budgetViolationRate <= 1);
});
