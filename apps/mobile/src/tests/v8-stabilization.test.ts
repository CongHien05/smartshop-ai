import assert from 'node:assert/strict';
import test from 'node:test';
import {
  describeRecommendationStrategyVi,
  filterRealMobileProductIds,
  formatMobileShopFallback,
  getMobileItemQty,
  isLikelyExpoWebCorsError,
  isUuidLikeMobile,
  matchesVietnameseMobile,
  mergeUniqueMobileById,
  normalizeVietnameseMobile,
  resolveMobileCheckoutSelection,
  setMobileItemQty,
} from '../lib/commerce/v8-helpers';

test('V8 Mobile: describeRecommendationStrategyVi returns honest Vietnamese copy without fabricated AI scores (BUG-03)', () => {
  const personalized = describeRecommendationStrategyVi({
    strategy: 'content',
    personalized: true,
    fallback_reason: null,
  });
  assert.equal(personalized.badge, 'Cá nhân hóa');
  assert.ok(!personalized.description.includes('Điểm thô'));

  const popularityFallback = describeRecommendationStrategyVi({
    strategy: 'popularity',
    personalized: false,
    fallback_reason: 'cold_start',
  });
  assert.equal(popularityFallback.badge, 'Phổ biến');
  assert.ok(popularityFallback.description.includes('phổ biến'));

  const recentFallback = describeRecommendationStrategyVi({
    strategy: 'recent',
    personalized: false,
    fallback_reason: 'no_events',
  });
  assert.equal(recentFallback.badge, 'Mới cập nhật');
  assert.ok(recentFallback.description.includes('mới cập nhật'));
});

test('V8 Mobile: resolveMobileCheckoutSelection isolates Buy Now & selected cart items per shop (BUG-13)', () => {
  const available = [
    { id: 'ci-a', product_id: 'prod-a' },
    { id: 'ci-b', product_id: 'prod-b' },
    { id: 'ci-c', product_id: 'prod-c' },
  ];

  // Buy Now prod-b only selects ci-b
  assert.deepEqual(
    resolveMobileCheckoutSelection(available, { productId: 'prod-b' }),
    ['ci-b']
  );

  // Selected cartItemIds only checks out selected subset
  assert.deepEqual(
    resolveMobileCheckoutSelection(available, { cartItemIds: ['ci-a', 'ci-c', 'invalid'] }),
    ['ci-a', 'ci-c']
  );

  // Fallback selects all available shop items
  assert.deepEqual(resolveMobileCheckoutSelection(available, {}), ['ci-a', 'ci-b', 'ci-c']);
});

test('V8 Mobile: VideoProductSheet per-product quantity map stays independent and clamped 1..10 (BUG-14)', () => {
  let qtyMap: Record<string, number> = {};
  assert.equal(getMobileItemQty(qtyMap, 'p1'), 1);
  qtyMap = setMobileItemQty(qtyMap, 'p1', 3);
  assert.equal(getMobileItemQty(qtyMap, 'p1'), 3);
  assert.equal(getMobileItemQty(qtyMap, 'p2'), 1);

  qtyMap = setMobileItemQty(qtyMap, 'p2', 25);
  assert.equal(getMobileItemQty(qtyMap, 'p2'), 10);
  qtyMap = setMobileItemQty(qtyMap, 'p1', -5);
  assert.equal(getMobileItemQty(qtyMap, 'p1'), 1);
});

test('V8 Mobile: filterRealMobileProductIds strips prod-01 fixtures in Real Mode (BUG-08, BUG-12)', () => {
  const u1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const u2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  assert.equal(isUuidLikeMobile(u1), true);
  assert.equal(isUuidLikeMobile('prod-01'), false);

  assert.deepEqual(filterRealMobileProductIds(['prod-01', 'prod-09', u1, u1, u2]), [u1, u2]);
  assert.deepEqual(filterRealMobileProductIds(['prod-01', u1, u2], [u2]), [u2]);
});

test('V8 Mobile: Vietnamese search normalization, cursor dedupe, shop fallback & Expo Web CORS detection (BUG-04, BUG-09, BUG-10, BUG-11)', () => {
  assert.equal(normalizeVietnameseMobile('Đồng Hồ Thông Minh'), 'dong ho thong minh');
  assert.equal(matchesVietnameseMobile('Đồng hồ thông minh OLED', 'dong ho thong minh'), true);
  assert.equal(matchesVietnameseMobile('Tai nghe không dây', 'ban phim'), false);

  const merged = mergeUniqueMobileById([{ id: '1' }, { id: '2' }], [{ id: '2' }, { id: '3' }]);
  assert.deepEqual(
    merged.map((i) => i.id),
    ['1', '2', '3']
  );

  const rawUuid = '12345678-1234-4123-8123-123456789abc';
  const label = formatMobileShopFallback(rawUuid);
  assert.ok(!label.includes(rawUuid));
  assert.ok(label.startsWith('Cửa hàng #'));

  assert.equal(isLikelyExpoWebCorsError('Failed to fetch', 'web'), true);
  assert.equal(isLikelyExpoWebCorsError('Failed to fetch', 'ios'), false);
  assert.equal(isLikelyExpoWebCorsError('Không tìm thấy sản phẩm', 'web'), false);
});
