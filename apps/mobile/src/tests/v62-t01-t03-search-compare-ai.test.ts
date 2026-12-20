import test from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_PRODUCTS } from '../lib/mocks/catalog';
import {
  applyPaginatedPageResult,
  createAsyncSearchCoordinator,
  filterAndRankProducts,
  normalizeVietnameseText,
  validatePriceRange,
} from '../lib/commerce/search-filter';
import {
  analyzeMobileComparison,
  buildDemoAiAnswer,
  computeRecommendations,
  DEFAULT_FAIRFEED,
} from '../lib/recommendation-engine';
import {
  createRealAiChatRunner,
  fetchRealRecommendationsViewModel,
  findSimilarProductsInBudget,
} from '../lib/ai/ai-provider';
import type { AiAnswer, RealRecommendationResponse } from '../lib/types';
import type { ApiResult } from '../lib/api/http-core';

test('T01: Vietnamese diacritic-insensitive search, exact-first ranking, min>max validation, race drop & pagination error retention', async () => {
  assert.equal(normalizeVietnameseText('Áo Thun Đỏ'), 'ao thun do');
  assert.equal(normalizeVietnameseText('Đồng Hồ Thông Minh'), 'dong ho thong minh');

  const aoThunRes = filterAndRankProducts(MOCK_PRODUCTS, { query: 'ao thun' });
  assert.ok(aoThunRes.items.some((p) => p.name.includes('Áo Thun Cotton Organic Premium')));

  const dongHoRes = filterAndRankProducts(MOCK_PRODUCTS, { query: 'dong ho' });
  assert.ok(dongHoRes.items.some((p) => p.name.includes('Đồng Hồ')));

  // Exact full-name match ranks ahead of partial match
  const exactRes = filterAndRankProducts(MOCK_PRODUCTS, { query: 'ao thun cotton organic premium' });
  assert.equal(exactRes.items[0]?.name, 'Áo Thun Cotton Organic Premium');

  // Invalid price range min > max rejected cleanly
  const badPrice = validatePriceRange('900000', '300000');
  assert.equal(badPrice.valid, false);
  assert.ok(badPrice.errorMessage);

  // Race guard: slow query A arriving after faster query B is discarded as stale
  const coord = createAsyncSearchCoordinator<string>();
  let resolveA!: (v: string) => void;
  const pA = coord.run(() => new Promise<string>((r) => { resolveA = r; }));
  const resB = await coord.run(async () => 'result-B');
  resolveA('result-A');
  const resA = await pA;
  assert.equal(resB.stale, false);
  assert.equal(resB.data, 'result-B');
  assert.equal(resA.stale, true);

  // Cursor pagination: page 2 error preserves page 1 items
  let pageState = applyPaginatedPageResult(
    { items: [], nextCursor: null, loadMoreError: null },
    { ok: true, items: [{ id: 'p1' }, { id: 'p2' }], nextCursor: 'cur-2', reset: true }
  );
  assert.equal(pageState.items.length, 2);
  pageState = applyPaginatedPageResult(pageState, { ok: false, errorMessage: 'Mất kết nối tải trang 2' });
  assert.equal(pageState.items.length, 2);
  assert.equal(pageState.nextCursor, 'cur-2');
  assert.equal(pageState.loadMoreError, 'Mất kết nối tải trang 2');
});

test('T02: Smart Compare real VND budget deltas (3 states), diff-only attributes, cross-category honesty, no fake visual evidence on technical fixture', () => {
  // prod-01 = 449.000 VND (cat-01), prod-07 = 299.000 VND (cat-01), prod-03 = 1.290.000 VND (cat-01)
  const withBudget = analyzeMobileComparison(['prod-01', 'prod-03'], 500000, MOCK_PRODUCTS);
  assert.equal(withBudget.isCrossCategory, false);
  const row01 = withBudget.items.find((i) => i.product.id === 'prod-01')!;
  const row03 = withBudget.items.find((i) => i.product.id === 'prod-03')!;

  assert.equal(row01.withinBudget, true);
  assert.equal(row01.budgetDeltaVnd, 51000);
  assert.equal(row01.budgetDeltaLabel, 'Còn 51.000 ₫');

  assert.equal(row03.withinBudget, false);
  assert.equal(row03.budgetDeltaVnd, -790000);
  assert.equal(row03.budgetDeltaLabel, 'Vượt 790.000 ₫');

  // Diff-only attribute filtering works deterministically
  assert.ok(withBudget.alignedAttributeRows.length > 0);
  assert.ok(withBudget.alignedAttributeRows.some((r) => r.differs));

  // Unset budget state
  const unsetBudget = analyzeMobileComparison(['prod-01', 'prod-03'], null, MOCK_PRODUCTS);
  assert.equal(unsetBudget.items[0].budgetDeltaLabel, 'Chưa đặt ngân sách');
  assert.equal(unsetBudget.items[0].withinBudget, null);

  // Cross-category comparison does NOT force incompatible specs table
  const cross = analyzeMobileComparison(['prod-01', 'prod-02'], 500000, MOCK_PRODUCTS);
  assert.equal(cross.isCrossCategory, true);
  assert.equal(cross.alignedAttributeRows.length, 0);

  // Technical fixtures never fabricate visualSupportedCount > 0
  for (const item of withBudget.items) {
    assert.equal(item.breakdown.visualSupportedCount, 0);
  }
});

test('T03: Similar products in budget (exact origin B, same category), Real API UUID/limit contract, stale AI chat drop & opt-in privacy OFF', async () => {
  // Video vid-02 links prod-02 (159k, cat-02) & prod-11 (245k, cat-02). Open AI from prod-11 (product B!)
  const originB = MOCK_PRODUCTS.find((p) => p.id === 'prod-11')!;
  const sim = findSimilarProductsInBudget({
    originProduct: originB,
    catalog: MOCK_PRODUCTS,
    budgetLimitVnd: 200000,
    mode: 'cheaper',
  });
  assert.equal(sim.origin.id, 'prod-11');
  assert.ok(sim.suggestions.length >= 1);
  // Every suggestion is strictly same category & strictly cheaper with exact VND delta
  for (const s of sim.suggestions) {
    assert.equal(s.product.category_id, originB.category_id);
    assert.ok(s.priceDeltaVnd < 0);
    assert.ok(s.priceDeltaLabel.startsWith('Rẻ hơn '));
  }

  // When budget is too low -> empty with concrete recovery action (never swaps category!)
  const simTooLow = findSimilarProductsInBudget({
    originProduct: originB,
    catalog: MOCK_PRODUCTS,
    budgetLimitVnd: 50000,
    mode: 'within_budget',
  });
  assert.equal(simTooLow.suggestions.length, 0);
  assert.ok(simTooLow.recoveryActions.some((a) => a.id === 'increase_budget'));

  // Vietnamese without diacritics works in Demo AI chat too
  const demoChat = buildDemoAiAnswer('ao thun duoi 300k', null, MOCK_PRODUCTS);
  assert.equal(demoChat.status, 'answered');
  assert.ok(demoChat.products.length > 0);

  // Real GET /recommendations: strips non-UUID context_product_id, clamps limit 1..10, handles <K & thumbnail_url: null
  const capturedReqs: { limit: number; context_product_id?: string }[] = [];
  const validUuid = '123e4567-e89b-42d3-a456-426614174000';
  const recRes = await fetchRealRecommendationsViewModel({
    limit: 25,
    contextProductId: 'prod-11', // non-UUID must NOT be sent
    localBudgetCapVnd: 500000,
    fetcher: async (req): Promise<ApiResult<RealRecommendationResponse>> => {
      capturedReqs.push(req);
      return {
        ok: true,
        status: 200,
        data: {
          items: [
            {
              product: {
                id: validUuid,
                name: 'Tai nghe mẫu',
                price_amount: '350000',
                thumbnail_url: null,
                in_stock: true,
                shop_id: 'shop-1',
                category_id: 'cat-1',
              },
              score: 0.9,
              reason: 'Phổ biến',
            },
          ],
          personalized: false,
          strategy: 'popular_fallback',
          fallback_reason: 'insufficient_history',
        },
        requestId: 'req-rec',
        retryAfterSec: null,
      };
    },
  });
  assert.equal(capturedReqs[0].limit, 10);
  assert.equal(capturedReqs[0].context_product_id, undefined);
  assert.equal(recRes.status, 'ok');
  assert.equal(recRes.items.length, 1);
  assert.equal(recRes.items[0].product.thumbnail_url, null);
  assert.equal(recRes.personalized, false);
  assert.ok(recRes.localFilterNotice && recRes.localFilterNotice.includes('cục bộ'));

  // Real POST /ai/chat: stale response dropped + 429 Retry-After handled
  let resolveSlow!: (v: ApiResult<AiAnswer>) => void;
  const chatRunner = createRealAiChatRunner(async (q): Promise<ApiResult<AiAnswer>> => {
    if (q === 'slow-query') {
      return new Promise((r) => { resolveSlow = r; });
    }
    if (q === 'rate-limit') {
      return {
        ok: false,
        status: 429,
        retryAfterSec: 7,
        error: { code: 'RATE_LIMITED', message: 'Too many requests' },
      };
    }
    return {
      ok: true,
      status: 200,
      data: { status: 'no_match', message: 'Không tìm thấy', products: [] },
      requestId: 'req-nm',
      retryAfterSec: null,
    };
  });

  const pSlow = chatRunner.ask('slow-query');
  const fast429 = await chatRunner.ask('rate-limit');
  resolveSlow({
    ok: true,
    status: 200,
    data: { status: 'answered', message: 'Stale', products: [] },
    requestId: 'req-stale',
    retryAfterSec: null,
  });
  const slowRes = await pSlow;
  assert.equal(slowRes.stale, true);
  assert.equal(fast429.status, 'rate_limited');
  assert.equal(fast429.retryAfterSec, 7);

  // Opt-in OFF ignores video signals completely
  const recsOff = computeRecommendations({
    catalog: MOCK_PRODUCTS,
    signals: [
      {
        videoId: 'vid-01',
        categoryIds: ['cat-01'],
        productIds: ['prod-01'],
        watchSeconds: 15,
        durationSeconds: 15,
        completed: true,
        skipped: false,
        liked: true,
        productClickedIds: ['prod-01'],
      },
    ],
    consentGranted: false,
    preferredCategoryIds: [],
    budgetLimitVnd: null,
    fairFeed: DEFAULT_FAIRFEED,
  });
  assert.ok(
    recsOff.every((r) => !r.contributions.some((c) => c.key.startsWith('watch-') || c.key.startsWith('click-')))
  );
});
