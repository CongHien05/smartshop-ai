import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MOCK_PRODUCTS, MOCK_SHOPS } from '../lib/mocks/catalog';
import {
  executeSellerScopedCheckout,
  parseVndInteger,
  setCartProductQuantityAbsolute,
  upsertCartItemList,
} from '../lib/commerce/cart-logic';
import { evaluateGiftBoxMetrics } from '../lib/noel/gift-engine';
import {
  buildGiftComparisonEntries,
  executeGiftBoxBatchAdd,
  groupGiftBoxItemsBySeller,
  updatePriceSnapshotPreservingExisting,
} from '../lib/noel/gift-batch-add';
import {
  MAX_RECENTLY_VIEWED,
  buildScopedGiftBoxKey,
  buildScopedRecentlyViewedKey,
  buildScopedWishlistKey,
  buildThemeStorageKey,
  createMemoryPersistenceAdapter,
  parseStoredGiftBoxPayload,
  parseStoredThemePreference,
  pushRecentlyViewedId,
  sanitizeStorageKey,
} from '../lib/noel/noel-storage';
import type { Address, CartItem, ProductCard } from '../lib/types';

const MOBILE_ROOT = fs.existsSync(path.resolve('package.json'))
  ? path.resolve('.')
  : path.resolve('apps', 'mobile');
const SRC_ROOT = path.join(MOBILE_ROOT, 'src');

test('V7.1-P1.3: Gift Box Partial Add (prod-01 x10, prod-09 x0) + retry failed only without duplicating prod-09', () => {
  const prod01 = MOCK_PRODUCTS.find((p) => p.id === 'prod-01')!;
  const prod09 = MOCK_PRODUCTS.find((p) => p.id === 'prod-09')!;
  assert.ok(prod01 && prod09);

  // Start cart with prod-01 x10 and prod-09 x0
  let seq = 1;
  let cart: CartItem[] = [
    {
      id: 'ci-init-1',
      product_id: prod01.id,
      shop_id: prod01.shop_id,
      quantity: 10,
      availability: 'available',
      product: prod01,
    },
  ];

  const addItemFn = (product: ProductCard, qty: number) => {
    const res = upsertCartItemList(cart, product, qty, () => `ci-test-${seq++}`);
    if (res.added) {
      cart = res.items;
      return { ok: true, addedQty: res.addedQty, nextQty: res.nextQty };
    }
    return {
      ok: false,
      addedQty: 0,
      nextQty: res.nextQty,
      reason: res.reason,
    };
  };

  // Step 1: Add box [prod-01, prod-09]
  const firstBatch = executeGiftBoxBatchAdd({
    items: [prod01, prod09],
    addItemFn,
  });

  assert.equal(firstBatch.status, 'partial');
  assert.equal(firstBatch.succeeded.length, 1);
  assert.equal(firstBatch.succeeded[0].productId, 'prod-09');
  assert.equal(firstBatch.succeeded[0].nextQty, 1);
  assert.equal(firstBatch.failed.length, 1);
  assert.equal(firstBatch.failed[0].productId, 'prod-01');
  assert.equal(firstBatch.failed[0].reasonCode, 'LIMIT_REACHED');

  assert.equal(cart.find((c) => c.product_id === 'prod-01')?.quantity, 10);
  assert.equal(cart.find((c) => c.product_id === 'prod-09')?.quantity, 1);

  // Step 2: Reduce prod-01 to 9 and retry ONLY failed IDs
  const reduced = setCartProductQuantityAbsolute(cart, prod01, 9, () => `ci-test-${seq++}`);
  assert.equal(reduced.ok, true);
  cart = reduced.items;
  assert.equal(cart.find((c) => c.product_id === 'prod-01')?.quantity, 9);

  const retryBatch = executeGiftBoxBatchAdd({
    items: [prod01, prod09],
    onlyProductIds: firstBatch.failed.map((f) => f.productId),
    addItemFn,
  });

  assert.equal(retryBatch.status, 'all_succeeded');
  assert.equal(retryBatch.succeeded.length, 1);
  assert.equal(retryBatch.succeeded[0].productId, 'prod-01');
  assert.equal(retryBatch.failed.length, 0);

  // Final assertion: prod-01 is 10, prod-09 is STILL 1 (NOT duplicated to 2!)
  assert.equal(cart.find((c) => c.product_id === 'prod-01')?.quantity, 10);
  assert.equal(cart.find((c) => c.product_id === 'prod-09')?.quantity, 1);
});

test('V7.1-P1.3b: Changing item B in Gift Box NEVER silently confirms pending price change on item A', () => {
  const liveCatalog = MOCK_PRODUCTS.map((p) =>
    p.id === 'prod-01' ? { ...p, price_amount: '499000' } : p
  );
  // Original box snapshot had prod-01 @ 449000 and prod-09 @ 299000
  const prevSnapshot = { 'prod-01': 449_000, 'prod-09': 299_000 };

  // User swaps prod-09 -> prod-02
  const updatedSnapshot = updatePriceSnapshotPreservingExisting({
    prevSnapshot,
    nextProductIds: ['prod-01', 'prod-02'],
    catalogProducts: liveCatalog,
  });

  // prod-01 MUST retain 449000 snapshot so Seller price change is STILL flagged!
  assert.equal(updatedSnapshot['prod-01'], 449_000);
  assert.equal(updatedSnapshot['prod-02'], 159_000);
  assert.equal(updatedSnapshot['prod-09'], undefined);

  const metrics = evaluateGiftBoxMetrics({
    productIds: ['prod-01', 'prod-02'],
    products: liveCatalog,
    budgetVnd: 800_000,
    priceSnapshot: updatedSnapshot,
  });
  assert.deepEqual(metrics.priceChangedIds, ['prod-01']);
});

test('V7.1-P1.2 & P2.D: Native SecureStore key sanitization, corrupt JSON recovery, scope isolation & Recently Viewed max 10', async () => {
  // SecureStore forbids ':' in keys
  for (const key of [
    buildThemeStorageKey(),
    buildScopedWishlistKey('demo', 'user:123/abc'),
    buildScopedGiftBoxKey('real', 'guest'),
    buildScopedRecentlyViewedKey('demo', 'user-a'),
  ]) {
    assert.ok(
      /^[a-zA-Z0-9._-]+$/.test(key),
      `Key ${key} must comply with expo-secure-store charset`
    );
  }
  assert.equal(sanitizeStorageKey('smartshop:v1:user/1'), 'smartshop_v1_user_1');

  // Scope isolation (demo vs real, user-a vs user-b)
  assert.notEqual(
    buildScopedWishlistKey('demo', 'user-a'),
    buildScopedWishlistKey('real', 'user-a')
  );
  assert.notEqual(
    buildScopedWishlistKey('demo', 'user-a'),
    buildScopedWishlistKey('demo', 'user-b')
  );

  // Corrupt JSON resilience
  assert.deepEqual(parseStoredThemePreference('{corrupt-json'), {
    mode: 'auto',
    festiveEffects: true,
  });
  const fallbackBox = {
    title: 'Hộp quà của bạn',
    recipient: 'friends' as const,
    interests: ['explore' as const],
    budgetVnd: null,
    productIds: [] as string[],
    priceSnapshot: {},
  };
  assert.deepEqual(parseStoredGiftBoxPayload('{broken', fallbackBox), fallbackBox);

  // Round-trip persistence adapter check
  const mem = createMemoryPersistenceAdapter();
  await mem.setItem(buildThemeStorageKey(), JSON.stringify({ mode: 'classic', festiveEffects: false }));
  const loaded = await mem.getItem(buildThemeStorageKey());
  assert.deepEqual(parseStoredThemePreference(loaded.value), {
    mode: 'classic',
    festiveEffects: false,
  });

  // Recently Viewed: dedupe, newest first, max 10
  let recent: string[] = [];
  for (let i = 1; i <= 12; i++) {
    recent = pushRecentlyViewedId(recent, `prod-${String(i).padStart(2, '0')}`);
  }
  assert.equal(recent.length, MAX_RECENTLY_VIEWED);
  assert.equal(recent[0], 'prod-12');
  assert.equal(recent[9], 'prod-03');
  // Re-viewing prod-05 moves it to front without duplicating
  recent = pushRecentlyViewedId(recent, 'prod-05');
  assert.equal(recent.length, MAX_RECENTLY_VIEWED);
  assert.equal(recent[0], 'prod-05');
  assert.equal(recent.filter((id) => id === 'prod-05').length, 1);
});

test('V7.1-Flow3: Exact Cart Math (2.356.000đ -> checkout prod-01 449.000đ -> 3 lines, 4 units, 1.907.000đ)', () => {
  const byId = (id: string) => MOCK_PRODUCTS.find((p) => p.id === id)!;
  const cart: CartItem[] = [
    { id: 'ci-1', product_id: 'prod-01', shop_id: byId('prod-01').shop_id, quantity: 1, availability: 'available', product: byId('prod-01') },
    { id: 'ci-3', product_id: 'prod-03', shop_id: byId('prod-03').shop_id, quantity: 1, availability: 'available', product: byId('prod-03') },
    { id: 'ci-2', product_id: 'prod-02', shop_id: byId('prod-02').shop_id, quantity: 2, availability: 'available', product: byId('prod-02') },
    { id: 'ci-9', product_id: 'prod-09', shop_id: byId('prod-09').shop_id, quantity: 1, availability: 'available', product: byId('prod-09') },
  ];

  const sumVnd = (items: CartItem[]) =>
    items.reduce((acc, i) => acc + parseVndInteger(i.product!.price_amount) * i.quantity, 0);

  assert.equal(sumVnd(cart), 2_356_000);

  const addr: Address = {
    id: 'addr-1',
    recipient_name: 'Nguyễn Minh Anh',
    recipient_phone: '0901234567',
    address_text: '123 Lê Lợi, Q.1, TP.HCM',
  };

  const checkout = executeSellerScopedCheckout({
    cartItems: cart,
    shopId: byId('prod-01').shop_id,
    selectedCartItemIds: ['ci-1'],
    address: addr,
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-flow3-exact',
    submittedKeyMap: new Map(),
    orderIdFactory: () => 'ord-flow3-1',
  });

  assert.equal(checkout.ok, true);
  if (!checkout.ok) {
    throw new Error(checkout.error);
  }
  assert.equal(parseVndInteger(checkout.newOrder!.total_amount), 449_000);

  const remaining = checkout.nextCartItems;
  assert.equal(remaining.length, 3);
  assert.equal(remaining.reduce((s, i) => s + i.quantity, 0), 4);
  assert.equal(sumVnd(remaining), 1_907_000);
  assert.deepEqual(
    remaining.map((i) => ({ id: i.product_id, qty: i.quantity })),
    [
      { id: 'prod-03', qty: 1 },
      { id: 'prod-02', qty: 2 },
      { id: 'prod-09', qty: 1 },
    ]
  );
});

test('V7.1-P1.1, P1.4 & P2: Native Card libs, Real-mode config guard, Seller Grouping & Gift Compare max 3', () => {
  // Static guardrails: no hardcoded demo in noel-store, Native Card wires Clipboard + Sharing + ViewShot
  const storeSrc = fs.readFileSync(path.join(SRC_ROOT, 'lib/noel/noel-store.tsx'), 'utf8');
  assert.equal(storeSrc.includes("appMode: 'demo' | 'real' = 'demo'"), false);
  assert.equal(storeSrc.includes('isRealModeConfigured()'), true);

  const cardSrc = fs.readFileSync(path.join(SRC_ROOT, 'app/gifts/card.tsx'), 'utf8');
  assert.equal(cardSrc.includes('expo-clipboard'), true);
  assert.equal(cardSrc.includes('expo-sharing'), true);
  assert.equal(cardSrc.includes('react-native-view-shot'), true);
  assert.equal(cardSrc.includes('width: 1080'), true);
  assert.equal(cardSrc.includes('height: 1350'), true);

  // Seller grouping & Gift comparison (capped at 3, truthful VND budget fit)
  const items = [MOCK_PRODUCTS[0], MOCK_PRODUCTS[1], MOCK_PRODUCTS[2], MOCK_PRODUCTS[3]];
  const groups = groupGiftBoxItemsBySeller({
    items: items.slice(0, 3),
    resolveShopName: (id) => MOCK_SHOPS.find((s) => s.id === id)?.name ?? id,
  });
  assert.ok(groups.length >= 2);
  assert.equal(
    groups.reduce((s, g) => s + g.subtotalVnd, 0),
    items.slice(0, 3).reduce((s, p) => s + parseVndInteger(p.price_amount), 0)
  );

  const cmp = buildGiftComparisonEntries({
    products: items,
    interests: ['music'],
    budgetVnd: 500_000,
  });
  assert.equal(cmp.length, 3);
  assert.equal(cmp[0].budgetFitStatus, 'within');
  assert.equal(cmp[2].budgetFitStatus, 'over');
});
