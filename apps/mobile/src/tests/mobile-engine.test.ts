import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeRecommendations,
  DEFAULT_FAIRFEED,
  getClaimsForVideo,
  planMobileShoppingMission,
  analyzeMobileComparison,
  runMobileEvaluationSummary,
} from '../lib/recommendation-engine';
import { MOCK_VIDEOS } from '../lib/mocks/catalog';

test('Mobile recommendations are deterministic and respect opt-in consent', () => {
  const sigs = [
    {
      videoId: 'vid-05',
      categoryIds: ['cat-04'],
      productIds: ['prod-06'],
      watchSeconds: 15,
      durationSeconds: 15,
      completed: true,
      skipped: false,
      liked: true,
      productClickedIds: ['prod-06'],
    },
  ];
  const on = computeRecommendations({
    signals: sigs,
    consentGranted: true,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
    limit: 4,
  });
  const off = computeRecommendations({
    signals: sigs,
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
    limit: 4,
  });

  assert.equal(on[0].product.id, 'prod-06');
  assert.notEqual(off[0].product.id, 'prod-06');
});

test('FairFeed adjustment changes ranking scores', () => {
  const r1 = computeRecommendations({
    signals: [],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: 500000,
    fairFeed: { ...DEFAULT_FAIRFEED, evidenceQuality: 0 },
  });
  const r2 = computeRecommendations({
    signals: [],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: 500000,
    fairFeed: { ...DEFAULT_FAIRFEED, evidenceQuality: 2.0 },
  });
  assert.notDeepEqual(
    r1.map((i) => i.rawScore),
    r2.map((i) => i.rawScore)
  );
});

test('TrustLens video timestamps fall within video duration and cover statuses', () => {
  const vid03 = MOCK_VIDEOS.find((v) => v.id === 'vid-03')!;
  const claims = getClaimsForVideo('vid-03');
  assert.ok(claims.some((c) => c.verificationStatus === 'contradicted'));
  for (const c of claims) {
    assert.ok(c.timestampSeconds >= 0 && c.timestampSeconds <= (vid03.duration_ms ?? 60000) / 1000);
  }
});

test('IntentPilot parses budget, warns on missing webcam, and groups sellers', () => {
  const plan = planMobileShoppingMission({
    missionText: 'Tôi có 2 triệu đồng và muốn mua tai nghe, webcam và đèn bàn để học online.',
    budgetVnd: null,
    mustHaveRequirements: ['work_study'],
  });
  assert.equal(plan.budgetVnd, 2000000);
  assert.ok(plan.selected.some((p) => p.id === 'prod-01'));
  assert.ok(plan.selected.some((p) => p.id === 'prod-06'));
  assert.ok(plan.unfulfilledNeeds.some((w) => w.includes('webcam')));
  assert.ok(plan.sellerGroups.length >= 1);
});

test('Compare and evaluation summary produce valid non-NaN results', () => {
  const cmp = analyzeMobileComparison(['prod-01', 'prod-09'], 350000);
  assert.equal(cmp.items.length, 2);
  assert.equal(cmp.bestBudget?.id, 'prod-09');

  const evalSummary = runMobileEvaluationSummary();
  assert.ok(!Number.isNaN(evalSummary.avgPrecisionAt4));
  assert.ok(evalSummary.budgetViolationRate === 0);
  assert.equal(evalSummary.models.length, 4);
  assert.equal(evalSummary.scenarioRuns.length, 4);
});
