import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterRealProductIds,
  getProductQuantity,
  isUuidLike,
  matchesVietnameseQuery,
  mergeUniqueById,
  normalizeVietnamese,
  resolveInitialCheckoutSelection,
  setProductQuantity,
} from '../catalog-helpers';

test('V8 Web: normalizeVietnamese & matchesVietnameseQuery handle accented and accentless Vietnamese', () => {
  assert.equal(normalizeVietnamese('Đèn Bàn Học Chống Cận'), 'den ban hoc chong can');
  assert.equal(matchesVietnameseQuery('Tai nghe chụp tai chống ồn', 'tai nghe chong on'), true);
  assert.equal(matchesVietnameseQuery('Áo khoác gió thể thao', 'ao khoac the thao'), true);
  assert.equal(matchesVietnameseQuery('Đèn bàn học', 'may anh'), false);
  assert.equal(matchesVietnameseQuery('Bất kỳ sản phẩm nào', '   '), true);
});

test('V8 Web: filterRealProductIds rejects mock prod-01 IDs and deduplicates valid UUIDs (BUG-08, BUG-12)', () => {
  const realA = '11111111-1111-4111-8111-111111111111';
  const realB = '22222222-2222-4222-8222-222222222222';
  assert.equal(isUuidLike(realA), true);
  assert.equal(isUuidLike('prod-01'), false);

  const filtered = filterRealProductIds(['prod-01', realA, 'prod-09', realA, realB, '']);
  assert.deepEqual(filtered, [realA, realB]);
});

test('V8 Web: mergeUniqueById deduplicates cursor-paginated catalog items in order (BUG-11)', () => {
  const page1 = [
    { id: 'a', name: 'A1' },
    { id: 'b', name: 'B1' },
  ];
  const page2 = [
    { id: 'b', name: 'B-dup' },
    { id: 'c', name: 'C1' },
  ];
  const merged = mergeUniqueById(page1, page2);
  assert.deepEqual(
    merged.map((x) => x.id),
    ['a', 'b', 'c']
  );
  assert.equal(merged[1].name, 'B1');
});

test('V8 Web: resolveInitialCheckoutSelection isolates Buy Now & selected cart_item_ids without bundling other same-shop items (BUG-13)', () => {
  const shopCartItems = [
    { id: 'ci-1', product_id: 'p-1', shop_id: 'shop-1', availability: 'available' },
    { id: 'ci-2', product_id: 'p-2', shop_id: 'shop-1', availability: 'available' },
    { id: 'ci-3', product_id: 'p-3', shop_id: 'shop-1', availability: 'available' },
  ];

  // Buy Now for p-2 must select ONLY ci-2, leaving ci-1 and ci-3 untouched in cart
  assert.deepEqual(
    resolveInitialCheckoutSelection(shopCartItems, {
      preferredShopId: 'shop-1',
      preferredProductId: 'p-2',
    }),
    ['ci-2']
  );

  // Explicit cart_item_ids from Cart checkboxes must select ONLY those items
  assert.deepEqual(
    resolveInitialCheckoutSelection(shopCartItems, {
      preferredCartItemIds: ['ci-1', 'ci-3', 'ci-missing'],
    }),
    ['ci-1', 'ci-3']
  );

  // Explicit cart_item_ids takes precedence when provided alongside productId
  assert.deepEqual(
    resolveInitialCheckoutSelection(shopCartItems, {
      preferredShopId: 'shop-1',
      preferredProductId: 'p-1',
      preferredCartItemIds: ['ci-2'],
    }),
    ['ci-2']
  );

  // Shop-level fallback selects all available shop items
  assert.deepEqual(
    resolveInitialCheckoutSelection(shopCartItems, { preferredShopId: 'shop-1' }),
    ['ci-1', 'ci-2', 'ci-3']
  );
});

test('V8 Web: ProductBottomSheet per-product quantity state stays independent and bounded 1..10 (BUG-14)', () => {
  let state: Record<string, number> = {};
  assert.equal(getProductQuantity(state, 'p-1'), 1);
  assert.equal(getProductQuantity(state, 'p-2'), 1);

  state = setProductQuantity(state, 'p-1', 4);
  assert.equal(getProductQuantity(state, 'p-1'), 4);
  assert.equal(getProductQuantity(state, 'p-2'), 1);

  state = setProductQuantity(state, 'p-2', 99);
  assert.equal(getProductQuantity(state, 'p-2'), 10);
  assert.equal(getProductQuantity(state, 'p-1'), 4);

  state = setProductQuantity(state, 'p-1', 0);
  assert.equal(getProductQuantity(state, 'p-1'), 1);
});
