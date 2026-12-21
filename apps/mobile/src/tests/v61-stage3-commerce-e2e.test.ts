import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  beginCheckoutAttempt,
  buildCheckoutOwnerScope,
  clearPendingCheckoutAttempt,
  createCanonicalCheckoutDigest,
  loadPendingCheckoutAttempt,
  maskIdempotencyKey,
  persistPendingCheckoutAttempt,
  resolveCheckoutOutcome,
  type KeyValueStorageAdapter,
} from '../lib/commerce/checkout-machine';
import {
  executeSellerScopedCheckout,
  upsertCartItemList,
} from '../lib/commerce/cart-logic';
import { MOCK_PRODUCTS, INITIAL_ADDRESSES } from '../lib/mocks/catalog';
import { getSupabasePublishableKey, isRealModeConfigured } from '../lib/api/routing';

const MOBILE_ROOT = fs.existsSync(path.resolve('package.json'))
  ? path.resolve('.')
  : path.resolve('apps', 'mobile');

function createMemoryStorage(): KeyValueStorageAdapter {
  const map = new Map<string, string>();
  return {
    save: async (k, v) => {
      assert.ok(/^[A-Za-z0-9._-]+$/.test(k));
      map.set(k, v);
    },
    get: async (k) => map.get(k) ?? null,
    remove: async (k) => {
      map.delete(k);
    },
  };
}

test('Client env resolver supports EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY and ANON_KEY fallback', () => {
  const prevUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const prevPub = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const prevAnon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  try {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    assert.equal(getSupabasePublishableKey(), undefined);
    assert.equal(isRealModeConfigured(), false);

    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_demo_key';
    assert.equal(getSupabasePublishableKey(), 'sb_publishable_demo_key');
    assert.equal(isRealModeConfigured(), true);
  } finally {
    if (prevUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevPub === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
    if (prevAnon === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
  }
});

test('Checkout machine prevents double-tap, reuses same Idempotency-Key across 202/503 retries, and blocks payload mutation', async () => {
  const storage = createMemoryStorage();
  const ownerScope = buildCheckoutOwnerScope('demo', 'cust-demo');
  const items = [
    { id: 'ci-1', product_id: MOCK_PRODUCTS[0].id, quantity: 1, product: MOCK_PRODUCTS[0] },
  ];
  const digest = createCanonicalCheckoutDigest({
    shopId: 'shop-01',
    items,
    addressId: INITIAL_ADDRESSES[0].id,
    paymentMethod: 'demo_cod',
    quoteVersion: 1,
  });

  let keySeq = 0;
  const first = beginCheckoutAttempt({
    currentAttempt: null,
    ownerScope,
    shopId: 'shop-01',
    payloadDigest: digest,
    quoteVersion: 1,
    idempotencyFactory: () => `idem-test-00${++keySeq}-abcd1234`,
  });
  assert.equal(first.allowed, true);
  if (!first.allowed) return;
  assert.equal(first.reusedKey, false);

  // Double-tap while state === 'submitting' MUST be blocked
  const doubleTap = beginCheckoutAttempt({
    currentAttempt: first.attempt,
    ownerScope,
    shopId: 'shop-01',
    payloadDigest: digest,
    quoteVersion: 1,
    idempotencyFactory: () => `idem-test-00${++keySeq}-abcd1234`,
  });
  assert.equal(doubleTap.allowed, false);
  if (!doubleTap.allowed) {
    assert.equal(doubleTap.reason, 'IN_FLIGHT_SUBMITTING');
  }

  // Persist crashed submitting attempt -> reload recovers to processing_unknown
  await persistPendingCheckoutAttempt(storage, first.attempt);
  const recovered = await loadPendingCheckoutAttempt(storage, ownerScope, 'shop-01');
  assert.equal(recovered?.state, 'processing_unknown');
  assert.equal(recovered?.idempotencyKey, first.attempt.idempotencyKey);

  // Different ownerScope cannot read guest/other customer's pending attempt
  const otherOwner = await loadPendingCheckoutAttempt(
    storage,
    buildCheckoutOwnerScope('real', 'user-999'),
    'shop-01'
  );
  assert.equal(otherOwner, null);

  // Mutating payload (address change) while processing_unknown is blocked
  const changedDigest = createCanonicalCheckoutDigest({
    shopId: 'shop-01',
    items,
    addressId: 'addr-other',
    paymentMethod: 'demo_cod',
    quoteVersion: 1,
  });
  const mutatedTry = beginCheckoutAttempt({
    currentAttempt: recovered,
    ownerScope,
    shopId: 'shop-01',
    payloadDigest: changedDigest,
    quoteVersion: 1,
    idempotencyFactory: () => `idem-test-00${++keySeq}-abcd1234`,
  });
  assert.equal(mutatedTry.allowed, false);

  // 503 CHECKOUT_OUTCOME_UNKNOWN retains processing_unknown and reuses identical key on retry
  const after503 = resolveCheckoutOutcome(first.attempt, {
    ok: false,
    status: 503,
    errorCode: 'CHECKOUT_OUTCOME_UNKNOWN',
    retryAfterSeconds: 3,
  });
  assert.equal(after503.state, 'processing_unknown');

  const retry503 = beginCheckoutAttempt({
    currentAttempt: after503,
    ownerScope,
    shopId: 'shop-01',
    payloadDigest: digest,
    quoteVersion: 1,
    idempotencyFactory: () => `idem-test-00${++keySeq}-abcd1234`,
  });
  assert.equal(retry503.allowed, true);
  if (!retry503.allowed) return;
  assert.equal(retry503.reusedKey, true);
  assert.equal(retry503.attempt.idempotencyKey, first.attempt.idempotencyKey);

  // 202 PROCESSING -> succeeded clears storage cleanly
  const after202 = resolveCheckoutOutcome(retry503.attempt, {
    ok: false,
    status: 202,
    retryAfterSeconds: 2,
  });
  assert.equal(after202.state, 'processing_unknown');
  assert.equal(after202.retryAfterSeconds, 2);

  const succeeded = resolveCheckoutOutcome(after202, {
    ok: true,
    status: 201,
    orderId: 'order-201',
  });
  assert.equal(succeeded.state, 'succeeded');
  assert.equal(succeeded.orderId, 'order-201');
  await clearPendingCheckoutAttempt(storage, ownerScope, 'shop-01');
  assert.equal(await loadPendingCheckoutAttempt(storage, ownerScope, 'shop-01'), null);
});

test('Checkout machine handles 409 conflicts, 410 key expiry, and masks raw key in UI', () => {
  const baseAttempt = beginCheckoutAttempt({
    currentAttempt: null,
    ownerScope: 'demo:cust-demo',
    shopId: 'shop-01',
    payloadDigest: 'd1',
    quoteVersion: 1,
    idempotencyFactory: () => 'idem-secret-key-999988887777',
  });
  assert.equal(baseAttempt.allowed, true);
  if (!baseAttempt.allowed) return;

  const masked = maskIdempotencyKey(baseAttempt.attempt.idempotencyKey);
  assert.ok(!masked.includes('99998888'), 'Masked key must elide middle segment');

  const checkoutScreenSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'src', 'app', 'checkout', 'index.tsx'),
    'utf8'
  );
  assert.ok(checkoutScreenSrc.includes('maskIdempotencyKey('));

  const price409 = resolveCheckoutOutcome(baseAttempt.attempt, {
    ok: false,
    status: 409,
    errorCode: 'PRICE_CHANGED',
  });
  assert.equal(price409.state, 'failed');
  assert.equal(price409.failureAction, 'refresh_quote');

  const expired410 = resolveCheckoutOutcome(baseAttempt.attempt, {
    ok: false,
    status: 410,
    errorCode: 'IDEMPOTENCY_KEY_EXPIRED',
  });
  assert.equal(expired410.state, 'failed');
  assert.equal(expired410.failureAction, 'refresh_key');

  // Next submit after 410 rotates idempotency key cleanly
  let nextSeq = 0;
  const freshAfter410 = beginCheckoutAttempt({
    currentAttempt: expired410,
    ownerScope: 'demo:cust-demo',
    shopId: 'shop-01',
    payloadDigest: 'd1',
    quoteVersion: 2,
    idempotencyFactory: () => `idem-rotated-${++nextSeq}-zzzz1111`,
  });
  assert.equal(freshAfter410.allowed, true);
  if (freshAfter410.allowed) {
    assert.equal(freshAfter410.reusedKey, false);
    assert.notEqual(freshAfter410.attempt.idempotencyKey, baseAttempt.attempt.idempotencyKey);
  }
});

test('E2E multi-seller cart sequential checkout removes only purchased shop items with integer VND totals', () => {
  const shop1Prod = MOCK_PRODUCTS.find((p) => p.shop_id === 'shop-01' && p.in_stock)!;
  const shop2Prod = MOCK_PRODUCTS.find((p) => p.shop_id === 'shop-02' && p.in_stock)!;
  assert.ok(shop1Prod && shop2Prod);

  let cart = upsertCartItemList([], shop1Prod, 2, () => 'ci-s1').items;
  cart = upsertCartItemList(cart, shop2Prod, 1, () => 'ci-s2').items;
  const submitted = new Map<string, string>();

  const res1 = executeSellerScopedCheckout({
    cartItems: cart,
    shopId: 'shop-01',
    address: INITIAL_ADDRESSES[0],
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-e2e-shop1',
    submittedKeyMap: submitted,
    orderIdFactory: () => 'ord-e2e-1',
  });
  assert.equal(res1.ok, true);
  if (!res1.ok) return;
  assert.equal(res1.newOrder?.currency, 'VND');
  assert.equal(res1.newOrder?.total_amount, String(Number(shop1Prod.price_amount) * 2));
  assert.equal(res1.nextCartItems.length, 1);
  assert.equal(res1.nextCartItems[0].shop_id, 'shop-02');

  const res2 = executeSellerScopedCheckout({
    cartItems: res1.nextCartItems,
    shopId: 'shop-02',
    address: INITIAL_ADDRESSES[0],
    paymentMethod: 'demo_paid',
    idempotencyKey: 'idem-e2e-shop2',
    submittedKeyMap: submitted,
    orderIdFactory: () => 'ord-e2e-2',
  });
  assert.equal(res2.ok, true);
  if (!res2.ok) return;
  assert.equal(res2.nextCartItems.length, 0);
  assert.equal(res2.newOrder?.total_amount, String(Number(shop2Prod.price_amount)));
});
