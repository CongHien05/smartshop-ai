import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_ADDRESSES, MOCK_PRODUCTS } from '../lib/mocks/catalog';
import {
  executeSelectedCheckout,
  resolveCheckoutSelection,
  setCartProductQuantityAbsolute,
  upsertCartItemList,
} from '../lib/commerce/cart-logic';
import { createSerializedCartWriter } from '../lib/commerce/cart-writer';
import {
  beginCheckoutAttempt,
  buildCheckoutOwnerScope,
  createCanonicalCheckoutDigest,
  loadPendingCheckoutAttempt,
  persistPendingCheckoutAttempt,
  resolveCheckoutOutcome,
  runCheckoutConfirmationLoop,
  type KeyValueStorageAdapter,
} from '../lib/commerce/checkout-machine';
import { createHttpClient } from '../lib/api/http-core';
import type { CartItem, OrderSummary } from '../lib/types';

test('C01: Buy Now checks out ONLY selected cart_item_id and preserves unselected same-Seller, other-Seller & unavailable items', () => {
  const prod01 = MOCK_PRODUCTS.find((p) => p.id === 'prod-01')!; // shop-01
  const prod02 = MOCK_PRODUCTS.find((p) => p.id === 'prod-02')!; // shop-02
  const prod03 = MOCK_PRODUCTS.find((p) => p.id === 'prod-03')!; // shop-01, 1.290.000 VND

  const cart: CartItem[] = [
    { id: 'ci-1', product_id: prod01.id, shop_id: 'shop-01', quantity: 1, availability: 'available', product: prod01 },
    { id: 'ci-2', product_id: prod02.id, shop_id: 'shop-02', quantity: 2, availability: 'available', product: prod02 },
    { id: 'ci-hidden', product_id: 'prod-removed', shop_id: 'shop-01', quantity: 1, availability: 'unavailable', product: null },
    { id: 'ci-buy-now', product_id: prod03.id, shop_id: 'shop-01', quantity: 1, availability: 'available', product: prod03 },
  ];

  // Validate strict selection of ONLY ci-buy-now
  const sel = resolveCheckoutSelection({
    cartItems: cart,
    selectedCartItemIds: ['ci-buy-now'],
  });
  assert.equal(sel.ok, true);
  assert.equal(sel.shopId, 'shop-01');
  assert.equal(sel.validItems.length, 1);
  assert.equal(sel.totalVnd, 1290000);

  const submittedMap = new Map<string, string>();
  const checkout = executeSelectedCheckout({
    cartItems: cart,
    selectedCartItemIds: ['ci-buy-now'],
    address: INITIAL_ADDRESSES[0],
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-c01-buynow',
    submittedKeyMap: submittedMap,
    orderIdFactory: () => 'order-c01-1',
  });

  assert.equal(checkout.ok, true);
  if (!checkout.ok) return;
  assert.equal(checkout.orderId, 'order-c01-1');
  assert.equal(checkout.newOrder?.items.length, 1);
  assert.equal(checkout.newOrder?.items[0].product_id, prod03.id);
  assert.equal(checkout.newOrder?.total_amount, '1290000');

  // Unselected same-Seller (ci-1), other-Seller (ci-2), and unavailable (ci-hidden) MUST stay in cart
  const remainingIds = checkout.nextCartItems.map((i) => i.id);
  assert.deepEqual(remainingIds, ['ci-1', 'ci-2', 'ci-hidden']);

  // Multi-seller & unavailable selections are strictly blocked
  const multi = resolveCheckoutSelection({
    cartItems: cart,
    selectedCartItemIds: ['ci-1', 'ci-2'],
  });
  assert.equal(multi.ok, false);
  assert.equal(multi.reason, 'MULTIPLE_SELLERS');

  const unavail = resolveCheckoutSelection({
    cartItems: cart,
    selectedCartItemIds: ['ci-hidden'],
  });
  assert.equal(unavail.ok, false);
  assert.equal(unavail.reason, 'UNAVAILABLE_ITEMS');
});

test('C02: Serialized PUT /cart writer separates Add N vs Set N, prevents race overwrite, respects ceiling 10', async () => {
  const prod01 = MOCK_PRODUCTS.find((p) => p.id === 'prod-01')!;
  let serverQty = 2;
  const sentPayloads: { product_id: string; quantity: number }[] = [];

  const writer = createSerializedCartWriter({
    initialItems: [
      {
        id: 'ci-1',
        product_id: prod01.id,
        shop_id: prod01.shop_id,
        quantity: 2,
        availability: 'available',
        product: prod01,
      },
    ],
    putCart: async (productId: string, absoluteQuantity: number) => {
      sentPayloads.push({ product_id: productId, quantity: absoluteQuantity });
      await new Promise((r) => setTimeout(r, 10));
      serverQty = absoluteQuantity;
      return {
        ok: true,
        status: 200,
        data: {
          items: [
            {
              id: 'ci-1',
              product_id: prod01.id,
              shop_id: prod01.shop_id,
              quantity: serverQty,
              availability: 'available',
              product: prod01,
            },
          ],
        },
        requestId: 'req-put',
        retryAfterSec: null,
      };
    },
    getCart: async () => ({
      ok: true,
      status: 200,
      data: {
        items: [
          {
            id: 'ci-1',
            product_id: prod01.id,
            shop_id: prod01.shop_id,
            quantity: serverQty,
            availability: 'available',
            product: prod01,
          },
        ],
      },
      requestId: 'req-get',
      retryAfterSec: null,
    }),
  });

  // Add 3 when cart currently has 2 -> sends absolute 5
  const r1 = await writer.addDelta(prod01.id, 3);
  assert.equal(r1.ok, true);
  assert.equal(r1.appliedQuantity, 5);
  assert.equal(serverQty, 5);

  // Rapid concurrent +1, +1, +1 -> serialized sequentially -> 6, 7, 8 (no lost update!)
  const [c1, c2, c3] = await Promise.all([
    writer.addDelta(prod01.id, 1),
    writer.addDelta(prod01.id, 1),
    writer.addDelta(prod01.id, 1),
  ]);
  assert.equal(c1.appliedQuantity, 6);
  assert.equal(c2.appliedQuantity, 7);
  assert.equal(c3.appliedQuantity, 8);
  assert.equal(serverQty, 8);

  // Set absolute 3 (Buy Now replace) -> sends 3, NOT 8+3=11!
  const setRes = await writer.setAbsolute(prod01.id, 3);
  assert.equal(setRes.appliedQuantity, 3);
  assert.equal(serverQty, 3);
  assert.equal(sentPayloads.length, 5);

  // Demo ceiling 10 returns LIMIT_REACHED without fake success
  const fullCart: CartItem[] = [
    { id: 'ci-1', product_id: prod01.id, shop_id: prod01.shop_id, quantity: 10, availability: 'available', product: prod01 },
  ];
  const atCap = upsertCartItemList(fullCart, prod01, 1, () => 'ci-x');
  assert.equal(atCap.added, false);
  assert.equal(atCap.reason, 'LIMIT_REACHED');

  // Set absolute 4 on cart with 10 sets exactly 4
  const abs4 = setCartProductQuantityAbsolute(fullCart, prod01, 4, () => 'ci-x');
  assert.equal(abs4.ok, true);
  assert.equal(abs4.nextQty, 4);
});

test('C03: HTTP 202 Retry-After parsing, exact wait timer (2000ms), double-tap lock, timeout recovery keeping identical Idempotency-Key', async () => {
  // 1. Verify http-core parses Retry-After on HTTP 202 (ok: true)
  const client = createHttpClient({
    getBaseUrl: () => 'https://api.smartshop.test',
    getAnonKey: () => 'anon-test-key',
    getAccessToken: async () => 'jwt-test-token',
    fetchFn: async () =>
      new Response(JSON.stringify({ data: { state: 'processing' }, request_id: 'r-202' }), {
        status: 202,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '2' },
      }),
  });
  const res202 = await client<{ state: string }>('/checkout', { method: 'POST' });
  assert.equal(res202.ok, true);
  assert.equal(res202.status, 202);
  assert.equal(res202.retryAfterSec, 2);

  // 2. Verify double-tap lock during submitting
  const prod01 = MOCK_PRODUCTS[0];
  const items: CartItem[] = [
    { id: 'ci-1', product_id: prod01.id, shop_id: prod01.shop_id, quantity: 1, availability: 'available', product: prod01 },
  ];
  const digest = createCanonicalCheckoutDigest({
    shopId: prod01.shop_id,
    items,
    addressId: INITIAL_ADDRESSES[0].id,
    paymentMethod: 'demo_cod',
    quoteVersion: 1,
  });
  const start = beginCheckoutAttempt({
    currentAttempt: null,
    ownerScope: 'demo:cust-1',
    shopId: prod01.shop_id,
    payloadDigest: digest,
    quoteVersion: 1,
    idempotencyFactory: () => 'idem-fixed-key-c03',
  });
  assert.equal(start.allowed, true);
  if (!start.allowed) return;

  const doubleTap = beginCheckoutAttempt({
    currentAttempt: start.attempt,
    ownerScope: 'demo:cust-1',
    shopId: prod01.shop_id,
    payloadDigest: digest,
    quoteVersion: 1,
    idempotencyFactory: () => 'idem-should-not-be-used',
  });
  assert.equal(doubleTap.allowed, false);
  if (!doubleTap.allowed) assert.equal(doubleTap.reason, 'IN_FLIGHT_SUBMITTING');

  // 3. Fake-clock loop: 202 (Retry-After: 2) -> waits exact 2000ms -> 200 succeeded with IDENTICAL key
  const keysSent: string[] = [];
  const loop202 = await runCheckoutConfirmationLoop({
    attempt: start.attempt,
    expectedOwnerScope: 'demo:cust-1',
    getCurrentOwnerScope: () => 'demo:cust-1',
    sleep: async () => {},
    confirmCall: async (key, retryIndex) => {
      keysSent.push(key);
      if (retryIndex === 0) {
        return { ok: true, status: 202, state: 'processing', retryAfterSec: 2 };
      }
      return { ok: true, status: 200, state: 'succeeded', orderId: 'order-c03-single' };
    },
  });
  assert.equal(loop202.finalAttempt.state, 'succeeded');
  assert.equal(loop202.finalAttempt.orderId, 'order-c03-single');
  assert.deepEqual(loop202.waitedDelaysMs, [2000]);
  assert.deepEqual(keysSent, ['idem-fixed-key-c03', 'idem-fixed-key-c03']);

  // 4. Timeout/503 recovery keeps identical key & resolves to 1 order_id
  const keysTimeout: string[] = [];
  const loopTimeout = await runCheckoutConfirmationLoop({
    attempt: start.attempt,
    expectedOwnerScope: 'demo:cust-1',
    getCurrentOwnerScope: () => 'demo:cust-1',
    sleep: async () => {},
    confirmCall: async (key, retryIndex) => {
      keysTimeout.push(key);
      if (retryIndex === 0) {
        return { ok: false, status: 0, errorCode: 'TIMEOUT' };
      }
      return { ok: true, status: 200, state: 'succeeded', orderId: 'order-c03-timeout' };
    },
  });
  assert.equal(loopTimeout.finalAttempt.state, 'succeeded');
  assert.deepEqual(loopTimeout.waitedDelaysMs, [2000]);
  assert.deepEqual(keysTimeout, ['idem-fixed-key-c03', 'idem-fixed-key-c03']);
});

test('C04 & C05: 409/410 failure recovery actions & account switch/unmount cancels in-flight loop safely', async () => {
  const baseAttempt = {
    ownerScope: buildCheckoutOwnerScope('real', 'user-a'),
    shopId: 'shop-01',
    payloadDigest: 'dig-1',
    idempotencyKey: 'idem-key-orig-1234',
    quoteVersion: 1,
    state: 'submitting' as const,
    lastHttpStatus: null,
    lastErrorCode: null,
    retryAfterSeconds: null,
    orderId: null,
    errorTitle: null,
    errorDetail: null,
    failureAction: 'none' as const,
    updatedAtMs: 1000,
  };

  // C04 matrix
  assert.equal(resolveCheckoutOutcome(baseAttempt, { ok: false, status: 409, errorCode: 'PRICE_CHANGED' }).failureAction, 'refresh_quote');
  assert.equal(resolveCheckoutOutcome(baseAttempt, { ok: false, status: 409, errorCode: 'CART_CHANGED' }).failureAction, 'refresh_quote');
  assert.equal(resolveCheckoutOutcome(baseAttempt, { ok: false, status: 409, errorCode: 'QUOTE_EXPIRED' }).failureAction, 'refresh_quote');
  assert.equal(resolveCheckoutOutcome(baseAttempt, { ok: false, status: 409, errorCode: 'INSUFFICIENT_STOCK' }).failureAction, 'adjust_cart');
  assert.equal(resolveCheckoutOutcome(baseAttempt, { ok: false, status: 409, errorCode: 'IDEMPOTENCY_CONFLICT' }).failureAction, 'check_orders');
  assert.equal(resolveCheckoutOutcome(baseAttempt, { ok: false, status: 410, errorCode: 'IDEMPOTENCY_KEY_EXPIRED' }).failureAction, 'check_orders');

  // C05: Account switch mid-flight stops retry loop & isolates persisted storage
  let currentScope = buildCheckoutOwnerScope('real', 'user-a');
  const abortedRun = await runCheckoutConfirmationLoop({
    attempt: baseAttempt,
    expectedOwnerScope: 'real:user-a',
    getCurrentOwnerScope: () => currentScope,
    sleep: async () => {
      currentScope = buildCheckoutOwnerScope('real', 'user-b');
    },
    confirmCall: async () => ({ ok: true, status: 202, state: 'processing', retryAfterSec: 2 }),
  });
  assert.equal(abortedRun.abortedOrAccountChanged, true);
  assert.equal(abortedRun.attemptsExecuted, 1);

  const kv = new Map<string, string>();
  const storage: KeyValueStorageAdapter = {
    save: async (k, v) => { kv.set(k, v); },
    get: async (k) => kv.get(k) ?? null,
    remove: async (k) => { kv.delete(k); },
  };
  await persistPendingCheckoutAttempt(storage, baseAttempt);
  const userALoaded = await loadPendingCheckoutAttempt(storage, 'real:user-a', 'shop-01');
  const userBLoaded = await loadPendingCheckoutAttempt(storage, 'real:user-b', 'shop-01');
  assert.ok(userALoaded);
  assert.equal(userBLoaded, null);
});

test('C06: OrderSummary list DTO requires no items/shipping fields', () => {
  const realListOrder: OrderSummary = {
    id: 'ord-real-99',
    shop_id: 'shop-01',
    status: 'pending',
    payment_method: 'demo_cod',
    total_amount: '449000',
    currency: 'VND',
    created_at: '2026-12-20T10:00:00Z',
  };
  assert.equal(realListOrder.total_amount, '449000');
  assert.equal('items' in realListOrder, false);
  assert.equal('shipping' in realListOrder, false);
});
