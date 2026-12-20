import test from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_ADDRESSES, MOCK_PRODUCTS, MOCK_SHOPS } from '../mocks';
import {
  executeWebSelectedCheckout,
  parseVndInteger,
  setWebCartProductAbsoluteQty,
  upsertWebCartItem,
} from '../commerce-store';
import { evaluateGiftBoxMetrics } from '../noel/gift-engine';
import {
  MAX_RECENTLY_VIEWED,
  buildGiftComparisonEntries,
  buildRecentlyViewedStorageKey,
  executeGiftBoxBatchAdd,
  groupGiftBoxItemsBySeller,
  pushRecentlyViewedId,
  updatePriceSnapshotPreservingExisting,
} from '../noel/gift-batch-add';
import type { CartItem, ProductCard } from '../types';

test('Web V7.1-P1.3: Gift Box Partial Add (prod-01 x10, prod-09 x0) + retry failed only without duplicating prod-09', () => {
  const prod01 = MOCK_PRODUCTS.find((p) => p.id === 'prod-01')!;
  const prod09 = MOCK_PRODUCTS.find((p) => p.id === 'prod-09')!;
  let seq = 1;
  let cart: CartItem[] = [
    {
      id: 'wci-init-1',
      product_id: prod01.id,
      shop_id: prod01.shop_id,
      quantity: 10,
      availability: 'available',
      product: prod01,
    },
  ];

  const addItemFn = (product: ProductCard, qty: number) => {
    const res = upsertWebCartItem(cart, product, qty, () => `wci-t-${seq++}`);
    if (res.ok) cart = res.items;
    return res;
  };

  const first = executeGiftBoxBatchAdd({
    items: [prod01, prod09],
    addItemFn,
  });

  assert.equal(first.status, 'partial');
  assert.equal(first.succeeded.length, 1);
  assert.equal(first.succeeded[0].productId, 'prod-09');
  assert.equal(first.failed.length, 1);
  assert.equal(first.failed[0].productId, 'prod-01');
  assert.equal(first.failed[0].reasonCode, 'LIMIT_REACHED');
  assert.equal(cart.find((i) => i.product_id === 'prod-01')?.quantity, 10);
  assert.equal(cart.find((i) => i.product_id === 'prod-09')?.quantity, 1);

  // Reduce prod-01 -> 9 & retry failed only
  const set9 = setWebCartProductAbsoluteQty(cart, prod01, 9, () => `wci-t-${seq++}`);
  assert.equal(set9.ok, true);
  cart = set9.items;

  const retry = executeGiftBoxBatchAdd({
    items: [prod01, prod09],
    onlyProductIds: first.failed.map((f) => f.productId),
    addItemFn,
  });

  assert.equal(retry.status, 'all_succeeded');
  assert.equal(cart.find((i) => i.product_id === 'prod-01')?.quantity, 10);
  assert.equal(cart.find((i) => i.product_id === 'prod-09')?.quantity, 1);
});

test('Web V7.1-P1.3b: Preserves untouched item price snapshot on swap & flags pending price change', () => {
  const liveCatalog = MOCK_PRODUCTS.map((p) =>
    p.id === 'prod-01' ? { ...p, price_amount: '519000' } : p
  );
  const nextSnap = updatePriceSnapshotPreservingExisting({
    prevSnapshot: { 'prod-01': 449_000, 'prod-09': 299_000 },
    nextProductIds: ['prod-01', 'prod-02'],
    catalogProducts: liveCatalog,
  });
  assert.equal(nextSnap['prod-01'], 449_000);
  assert.equal(nextSnap['prod-02'], 159_000);

  const metrics = evaluateGiftBoxMetrics({
    productIds: ['prod-01', 'prod-02'],
    products: liveCatalog,
    budgetVnd: 800_000,
    priceSnapshot: nextSnap,
  });
  assert.deepEqual(metrics.priceChangedIds, ['prod-01']);
});

test('Web V7.1-Flow3: Exact Cart Math (2.356.000đ -> checkout prod-01 449.000đ -> 3 lines, 4 units, 1.907.000đ)', () => {
  const byId = (id: string) => MOCK_PRODUCTS.find((p) => p.id === id)!;
  const cart: CartItem[] = [
    { id: 'wci-1', product_id: 'prod-01', shop_id: byId('prod-01').shop_id, quantity: 1, availability: 'available', product: byId('prod-01') },
    { id: 'wci-3', product_id: 'prod-03', shop_id: byId('prod-03').shop_id, quantity: 1, availability: 'available', product: byId('prod-03') },
    { id: 'wci-2', product_id: 'prod-02', shop_id: byId('prod-02').shop_id, quantity: 2, availability: 'available', product: byId('prod-02') },
    { id: 'wci-9', product_id: 'prod-09', shop_id: byId('prod-09').shop_id, quantity: 1, availability: 'available', product: byId('prod-09') },
  ];

  const sumVnd = (items: CartItem[]) =>
    items.reduce((acc, i) => acc + parseVndInteger(i.product!.price_amount) * i.quantity, 0);

  assert.equal(sumVnd(cart), 2_356_000);

  const res = executeWebSelectedCheckout({
    cartItems: cart,
    selectedCartItemIds: ['wci-1'],
    address: MOCK_ADDRESSES[0],
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-web-flow3',
    submittedKeyMap: new Map(),
    orderIdFactory: () => 'order-web-flow3',
  });

  assert.equal(res.ok, true);
  assert.equal(parseVndInteger(res.newOrder!.total_amount), 449_000);
  assert.equal(res.nextCartItems.length, 3);
  assert.equal(res.nextCartItems.reduce((s, i) => s + i.quantity, 0), 4);
  assert.equal(sumVnd(res.nextCartItems), 1_907_000);
});

test('Web V7.1-P2: Gift Comparison (max 3), Seller Grouping & Recently Viewed (max 10, unique, scoped)', () => {
  const cmp = buildGiftComparisonEntries({
    products: MOCK_PRODUCTS.slice(0, 4),
    interests: ['music'],
    budgetVnd: 500_000,
  });
  assert.equal(cmp.length, 3);
  assert.equal(cmp[0].budgetFitStatus, 'within');
  assert.equal(cmp[2].budgetFitStatus, 'over');

  const groups = groupGiftBoxItemsBySeller({
    items: [MOCK_PRODUCTS[0], MOCK_PRODUCTS[1], MOCK_PRODUCTS[8]],
    resolveShopName: (id) => MOCK_SHOPS.find((s) => s.id === id)?.name ?? id,
  });
  assert.equal(groups.length, 2);

  assert.notEqual(
    buildRecentlyViewedStorageKey('demo', 'user-1'),
    buildRecentlyViewedStorageKey('real', 'user-1')
  );
  let recent: string[] = [];
  for (let i = 1; i <= 12; i++) {
    recent = pushRecentlyViewedId(recent, `prod-${String(i).padStart(2, '0')}`);
  }
  assert.equal(recent.length, MAX_RECENTLY_VIEWED);
  recent = pushRecentlyViewedId(recent, 'prod-04');
  assert.equal(recent.length, MAX_RECENTLY_VIEWED);
  assert.equal(recent[0], 'prod-04');
});
