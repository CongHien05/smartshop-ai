import test from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_PRODUCTS } from '../mocks';
import { resolveSeasonalTheme } from '../noel/theme-season';
import { resolveWebProductImage } from '../noel/demo-media';
import {
  CARD_LIMITS,
  buildWishlistStorageKey,
  countGraphemes,
  drawSurpriseGift,
  evaluateGiftBoxMetrics,
  findGiftRecommendations,
  sliceGraphemes,
  suggestGiftBox,
  swapOneGiftBoxItem,
  validateBudgetVndInput,
} from '../noel/gift-engine';

test('Web V7-A2: Seasonal Theme Engine obeys exact Asia/Ho_Chi_Minh Dec 1..26 boundaries', () => {
  const cases: [string, 'classic' | 'noel'][] = [
    ['2026-11-30T16:59:59Z', 'classic'],
    ['2026-11-30T17:00:00Z', 'noel'],
    ['2026-12-26T16:59:59Z', 'noel'],
    ['2026-12-26T17:00:00Z', 'classic'],
  ];

  for (const [iso, expected] of cases) {
    assert.equal(resolveSeasonalTheme('auto', iso), expected);
    assert.equal(resolveSeasonalTheme('classic', iso), 'classic');
    assert.equal(resolveSeasonalTheme('noel', iso), 'noel');
  }
});

test('Web V7-G1: Gift Finder matches Audio strictly & builds exact 748k Gift Box on 12-SKU Web catalog', () => {
  assert.equal(validateBudgetVndInput('800000').value, 800_000);
  assert.equal(validateBudgetVndInput('-50000').valid, false);
  assert.equal(validateBudgetVndInput('abc').valid, false);

  const rec = findGiftRecommendations({
    products: MOCK_PRODUCTS,
    interests: ['music'],
    budgetVnd: 800_000,
  });
  assert.equal(rec.items.length, 2);
  assert.deepEqual(
    rec.items.map((i) => i.product.id).sort(),
    ['prod-01', 'prod-09']
  );

  const box = suggestGiftBox({
    products: MOCK_PRODUCTS,
    interests: ['music'],
    budgetVnd: 800_000,
  });
  assert.equal(box.sameShop, true);
  assert.equal(box.totalVnd, 748_000);
  assert.equal(box.balanceVnd, 52_000);

  const exact = evaluateGiftBoxMetrics({
    productIds: box.productIds,
    products: MOCK_PRODUCTS,
    budgetVnd: 748_000,
  });
  assert.equal(exact.balanceVnd, 0);
  assert.equal(exact.isOverBudget, false);

  const over = evaluateGiftBoxMetrics({
    productIds: box.productIds,
    products: MOCK_PRODUCTS,
    budgetVnd: 700_000,
  });
  assert.equal(over.balanceVnd, -48_000);
  assert.equal(over.isOverBudget, true);
});

test('Web V7-G2: Gift Box Swap, Surprise non-repeat, Grapheme limits & Real-mode illustration guard', () => {
  const swap = swapOneGiftBoxItem({
    currentIds: ['prod-01', 'prod-09'],
    replaceId: 'prod-09',
    products: MOCK_PRODUCTS,
    interests: ['explore'],
    budgetVnd: 800_000,
  });
  assert.equal(swap.ok, true);
  assert.ok(swap.replacedWith && swap.replacedWith.id !== 'prod-01' && swap.replacedWith.id !== 'prod-09');

  const pool = findGiftRecommendations({
    products: MOCK_PRODUCTS,
    interests: ['music'],
    budgetVnd: 800_000,
  }).eligiblePool;
  const d1 = drawSurpriseGift({ candidates: pool, seenIds: [], randomFloat: 0.1 });
  const d2 = drawSurpriseGift({ candidates: pool, seenIds: d1.nextSeenIds, randomFloat: 0.9 });
  assert.ok(d1.item && d2.item && d1.item.product.id !== d2.item.product.id);
  assert.equal(d2.exhausted, true);

  assert.equal(countGraphemes('Gửi Minh Anh 🎄✨'), 15);
  assert.equal(countGraphemes(sliceGraphemes('🎄'.repeat(40), CARD_LIMITS.recipient)), CARD_LIMITS.recipient);

  // Real mode & TrustLens guard: NEVER return AI demo illustration!
  assert.equal(
    resolveWebProductImage({ productId: 'prod-01', imageUrl: null, isDemoMode: false }).src,
    null
  );
  assert.equal(
    resolveWebProductImage({
      productId: 'prod-01',
      imageUrl: null,
      isDemoMode: true,
      allowDemoIllustration: false,
    }).src,
    null
  );
  assert.equal(
    resolveWebProductImage({ productId: 'prod-01', imageUrl: null, isDemoMode: true }).src,
    '/noel/products/prod-01.webp'
  );

  assert.notEqual(buildWishlistStorageKey('demo', 'user-a'), buildWishlistStorageKey('demo', 'user-b'));
});
