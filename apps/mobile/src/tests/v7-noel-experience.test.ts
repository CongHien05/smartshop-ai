import test from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_PRODUCTS } from '../lib/mocks/catalog';
import { resolveSeasonalTheme } from '../lib/noel/theme-season';
import {
  CARD_LIMITS,
  buildWishlistStorageKey,
  countGraphemes,
  drawSurpriseGift,
  evaluateGiftBoxMetrics,
  findGiftRecommendations,
  parseStoredIdList,
  sliceGraphemes,
  suggestGiftBox,
  swapOneGiftBoxItem,
  validateBudgetVndInput,
} from '../lib/noel/gift-engine';

test('V7-A2: Seasonal Theme Engine matches all 4 Asia/Ho_Chi_Minh boundary timeCases & manual override wins', () => {
  const timeCases: [string, 'classic' | 'noel'][] = [
    ['2026-11-30T16:59:59Z', 'classic'],
    ['2026-11-30T17:00:00Z', 'noel'],
    ['2026-12-26T16:59:59Z', 'noel'],
    ['2026-12-26T17:00:00Z', 'classic'],
  ];

  for (const [iso, expected] of timeCases) {
    assert.equal(resolveSeasonalTheme('auto', iso), expected, `Auto boundary mismatch at ${iso}`);
    assert.equal(resolveSeasonalTheme('classic', iso), 'classic', `Manual classic must override at ${iso}`);
    assert.equal(resolveSeasonalTheme('noel', iso), 'noel', `Manual noel must override at ${iso}`);
  }
});

test('V7-G1: Gift Finder validates VND budgets, matches Audio strictly for Âm nhạc & builds exact 748k Gift Box', () => {
  assert.equal(validateBudgetVndInput('').valid, true);
  assert.equal(validateBudgetVndInput('').value, null);
  assert.equal(validateBudgetVndInput('800000').value, 800000);
  assert.equal(validateBudgetVndInput('0').valid, false);
  assert.equal(validateBudgetVndInput('-50000').valid, false);
  assert.equal(validateBudgetVndInput('500.5').valid, true); // stripped dot = 5005 VND integer
  assert.equal(validateBudgetVndInput('abc').valid, false);

  // Music interest at 800.000 VND -> strictly returns audio products (prod-01 & prod-09), NOT unrelated electronics
  const found = findGiftRecommendations({
    products: MOCK_PRODUCTS,
    interests: ['music'],
    budgetVnd: 800_000,
    limit: 3,
  });
  const foundIds = found.items.map((x) => x.product.id);
  assert.ok(foundIds.includes('prod-01'));
  assert.ok(foundIds.includes('prod-09'));
  assert.ok(!foundIds.includes('prod-03'), 'Smartwatch must not match Âm nhạc');
  assert.ok(!foundIds.includes('prod-06'), 'Desk lamp must not match Âm nhạc');

  // Exact fixtures.json Gift Box assertions
  const box = suggestGiftBox({
    products: MOCK_PRODUCTS,
    interests: ['music'],
    budgetVnd: 800_000,
  });
  assert.equal(box.sameShop, true);
  assert.deepEqual(box.shopIds, ['shop-01']);
  assert.equal(box.totalVnd, 748_000);
  assert.equal(box.balanceVnd, 52_000);
  assert.ok(box.productIds.includes('prod-01') && box.productIds.includes('prod-09'));

  // Verify 3 budget thresholds from fixtures.json (800k -> +52k, 748k -> 0, 700k -> -48k)
  const m800 = evaluateGiftBoxMetrics({ productIds: ['prod-01', 'prod-09'], products: MOCK_PRODUCTS, budgetVnd: 800_000 });
  const m748 = evaluateGiftBoxMetrics({ productIds: ['prod-01', 'prod-09'], products: MOCK_PRODUCTS, budgetVnd: 748_000 });
  const m700 = evaluateGiftBoxMetrics({ productIds: ['prod-01', 'prod-09'], products: MOCK_PRODUCTS, budgetVnd: 700_000 });
  assert.equal(m800.balanceVnd, 52_000);
  assert.equal(m748.balanceVnd, 0);
  assert.equal(m700.balanceVnd, -48_000);
  assert.equal(m700.isOverBudget, true);

  // Zero-match budget reports nearest price range honestly
  const noMatch = findGiftRecommendations({
    products: MOCK_PRODUCTS,
    interests: ['music'],
    budgetVnd: 100_000,
  });
  assert.equal(noMatch.items.length, 0);
  assert.deepEqual(noMatch.nearestPriceRange, { minVnd: 299_000, maxVnd: 449_000 });
});

test('V7-G2: Gift Box swap, Seller price-change detection, Surprise Gift cycle & Wishlist scope hygiene', () => {
  // Swap one item keeps the other item intact
  const swap = swapOneGiftBoxItem({
    currentIds: ['prod-01', 'prod-09'],
    replaceId: 'prod-09',
    products: MOCK_PRODUCTS,
    interests: ['explore'],
    budgetVnd: 900_000,
  });
  assert.equal(swap.ok, true);
  assert.equal(swap.nextIds[0], 'prod-01');
  assert.notEqual(swap.nextIds[1], 'prod-09');

  // Seller price mutation detection
  const mutatedProducts = MOCK_PRODUCTS.map((p) =>
    p.id === 'prod-01' ? { ...p, price_amount: '499000' } : p
  );
  const priceCheck = evaluateGiftBoxMetrics({
    productIds: ['prod-01', 'prod-09'],
    products: mutatedProducts,
    budgetVnd: 800_000,
    priceSnapshot: { 'prod-01': 449_000, 'prod-09': 299_000 },
  });
  assert.deepEqual(priceCheck.priceChangedIds, ['prod-01']);

  // Surprise Gift non-repeating across 0, 1, 3 candidates
  const emptyDraw = drawSurpriseGift({ candidates: [], seenIds: [] });
  assert.equal(emptyDraw.item, null);
  assert.equal(emptyDraw.exhausted, true);

  const pool3 = findGiftRecommendations({
    products: MOCK_PRODUCTS,
    interests: ['explore'],
    budgetVnd: 600_000,
    limit: 3,
  }).items;
  assert.equal(pool3.length, 3);
  const d1 = drawSurpriseGift({ candidates: pool3, seenIds: [], randomFloat: 0.1 });
  const d2 = drawSurpriseGift({ candidates: pool3, seenIds: d1.nextSeenIds, randomFloat: 0.5 });
  const d3 = drawSurpriseGift({ candidates: pool3, seenIds: d2.nextSeenIds, randomFloat: 0.9 });
  assert.equal(new Set([d1.item!.product.id, d2.item!.product.id, d3.item!.product.id]).size, 3);
  assert.equal(d3.exhausted, true);

  // Wishlist namespaced key & corrupt JSON resilience
  assert.notEqual(
    buildWishlistStorageKey('demo', 'guest'),
    buildWishlistStorageKey('demo', 'user-1')
  );
  assert.deepEqual(parseStoredIdList('{corrupt'), []);
  assert.deepEqual(parseStoredIdList('["prod-01","prod-01","prod-05"]'), ['prod-01', 'prod-05']);

  // Grapheme-safe card truncation never splits Vietnamese diacritics or emojis
  const sample = 'Chúc Giáng sinh 🎄✨ ấm áp thật nhiều niềm vui và hạnh phúc!';
  const sliced = sliceGraphemes(sample, CARD_LIMITS.recipient);
  assert.equal(countGraphemes(sliced), CARD_LIMITS.recipient);
});
