import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_FAIRFEED,
  analyzeMobileComparison,
  computeNormalizedFairFeedWeights,
  computeRecommendations,
  planMobileShoppingMission,
  runMobileEvaluationSummary,
  type VideoSignal,
} from '../lib/recommendation-engine';
import { MOCK_PRODUCTS } from '../lib/mocks/catalog';
import {
  ENABLE_EXPERIMENTAL_FRAME2SHOP,
  resolveFrame2ShopProposals,
} from '../lib/evidence/frame2shop-adapter';
import { answerThisMoment } from '../lib/ask-this-moment';

test('Recommendation contributions match rawScore within 0.01 including partial watch ratio', () => {
  const partialSignal: VideoSignal = {
    videoId: 'vid-01',
    categoryIds: ['cat-01'],
    productIds: ['prod-01'],
    watchSeconds: 8,
    durationSeconds: 16,
    completed: false,
    skipped: false,
    liked: true,
    productClickedIds: ['prod-01'],
  };

  const recs = computeRecommendations({
    signals: [partialSignal],
    consentGranted: true,
    preferredCategoryIds: ['cat-01'],
    budgetLimitVnd: 600000,
    mustHaveRequirements: ['long_battery'],
    fairFeed: {
      ...DEFAULT_FAIRFEED,
      personalRelevance: 1.4,
      priceSuitability: 1.2,
      discoveryDiversity: 1.6,
      evidenceQuality: 1.3,
      repetitionAvoidance: 1.5,
    },
    limit: 6,
  });

  assert.ok(recs.length >= 4);
  const top = recs.find((r) => r.product.id === 'prod-01');
  if (!top) throw new Error('Expected prod-01 in recommendations');
  assert.ok(
    top.contributions.some((c) => c.key === 'watch-vid-01' && c.points > 0),
    'Partial watch-ratio points must appear explicitly inside contributions'
  );

  for (const item of recs) {
    const sumContribs = Math.round(item.contributions.reduce((s, c) => s + c.points, 0) * 100) / 100;
    assert.ok(
      Math.abs(sumContribs - item.rawScore) <= 0.01,
      `Contribution sum (${sumContribs}) must equal rawScore (${item.rawScore}) for ${item.product.id}`
    );
  }
});

test('Consent gate blocks signal usage, dedupes duplicate videoIds, and hard budget excludes over-cap items', () => {
  const sig: VideoSignal = {
    videoId: 'vid-04',
    categoryIds: ['cat-06'],
    productIds: ['prod-04'],
    watchSeconds: 15,
    durationSeconds: 15,
    completed: true,
    skipped: false,
    liked: true,
    productClickedIds: ['prod-04'],
  };

  // Consent OFF ignores injected signals completely
  const noConsent = computeRecommendations({
    signals: [sig],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
  });
  const emptyBaseline = computeRecommendations({
    signals: [],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
  });
  assert.deepEqual(
    noConsent.map((r) => ({ id: r.product.id, raw: r.rawScore })),
    emptyBaseline.map((r) => ({ id: r.product.id, raw: r.rawScore }))
  );

  // Duplicate signals for identical videoId must not stack/inflate score
  const singleRecs = computeRecommendations({
    signals: [sig],
    consentGranted: true,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
  });
  const dupRecs = computeRecommendations({
    signals: [sig, sig, sig],
    consentGranted: true,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
  });
  assert.deepEqual(
    dupRecs.map((r) => ({ id: r.product.id, raw: r.rawScore })),
    singleRecs.map((r) => ({ id: r.product.id, raw: r.rawScore }))
  );

  // Hard budget filter strictly removes items exceeding budgetCap
  const strictBudget = computeRecommendations({
    signals: [sig],
    consentGranted: true,
    preferredCategoryIds: [],
    budgetLimitVnd: 300000,
    strictBudgetFilter: true,
    limit: 10,
  });
  assert.ok(strictBudget.length >= 2);
  for (const r of strictBudget) {
    assert.ok(Number(r.product.price_amount) <= 300000);
    assert.equal(r.budgetStatus, 'within');
  }

  // Normalized weights stay >= 0 and sum to ~1.0
  const norm = computeNormalizedFairFeedWeights({
    personalRelevance: -5,
    priceSuitability: 2.5,
    discoveryDiversity: 1.0,
    evidenceQuality: 1.5,
    repetitionAvoidance: 0.5,
  });
  const total =
    norm.personalRelevance +
    norm.priceSuitability +
    norm.discoveryDiversity +
    norm.evidenceQuality +
    norm.repetitionAvoidance;
  assert.ok(norm.personalRelevance === 0);
  assert.ok(Math.abs(total - 1.0) <= 0.01);
});

test('IntentPilot computes within-budget fallback option and Smart Compare flags contradictions without fake video badges', () => {
  const plan = planMobileShoppingMission({
    missionText: 'Tôi có 600k muốn mua tai nghe và loa bluetooth',
    budgetVnd: 600000,
    mustHaveRequirements: ['waterproof'],
  });
  assert.equal(plan.withinBudget, false);
  assert.ok(plan.withinBudgetOption !== null);
  assert.ok((plan.withinBudgetOption?.totalVnd ?? 0) <= 600000);
  assert.ok(plan.withinBudgetOption!.products.length >= 1);

  const cmp = analyzeMobileComparison(['prod-01', 'prod-03'], 700000, MOCK_PRODUCTS);
  assert.equal(cmp.items.length, 2);
  const p03 = cmp.items.find((i) => i.product.id === 'prod-03');
  if (!p03) throw new Error('Expected prod-03 in comparison');
  assert.equal(p03.breakdown.visualSupportedCount, 0);
  assert.ok(p03.breakdown.contradictedCount >= 1);
  assert.ok(p03.missing.some((m) => m.includes('mâu thuẫn')));

  const evalSummary = runMobileEvaluationSummary();
  assert.equal(evalSummary.models[0].name, 'Baseline A: Thứ tự Catalog');
});

test('Frame2Shop stays gated off by default and Ask This Moment downgrades technical fixture visual overrides', () => {
  assert.equal(ENABLE_EXPERIMENTAL_FRAME2SHOP, false);
  const gated = resolveFrame2ShopProposals({
    videoId: 'vid-01',
    mediaKind: 'product_demo',
    frameTimestampSec: 4,
    productIds: ['prod-01'],
  });
  assert.equal(gated.status, 'disabled');
  assert.equal(gated.proposals.length, 0);

  const blockedTech = resolveFrame2ShopProposals({
    videoId: 'vid-01',
    mediaKind: 'technical_fixture',
    frameTimestampSec: 4,
    productIds: ['prod-01'],
    enableExperimentalOverride: true,
  });
  assert.equal(blockedTech.status, 'blocked_technical_fixture');

  const momentAns = answerThisMoment({
    videoId: 'vid-01',
    currentTimeSec: 5,
    question: 'Chống ồn ANC có quay thật không?',
    isTechnicalFixture: true,
    claimsOverride: [
      {
        id: 'fake-vis',
        videoId: 'vid-01',
        productId: 'prod-01',
        timestampSeconds: 5,
        claimText: 'Thử nghiệm chống ồn ANC trực tiếp',
        sourceType: 'visual_demo',
        verificationStatus: 'supported',
        evidenceSummary: 'Mock test override',
      },
    ],
  });
  assert.equal(momentAns.status, 'grounded');
  assert.equal(momentAns.citations[0].claim.verificationStatus, 'insufficient');

  // Must safely abstain on unrelated warranty / waterproof questions for headphone vid-01
  const warrantyQ = answerThisMoment({
    videoId: 'vid-01',
    currentTimeSec: 6,
    question: 'Bảo hành 5 năm thế nào?',
    isTechnicalFixture: true,
  });
  assert.equal(warrantyQ.status, 'insufficient');
  assert.equal(warrantyQ.citations.length, 0);

  const waterproofQ = answerThisMoment({
    videoId: 'vid-01',
    currentTimeSec: 6,
    question: 'Có chống nước không?',
    isTechnicalFixture: true,
  });
  assert.equal(waterproofQ.status, 'insufficient');
  assert.equal(waterproofQ.citations.length, 0);
});
