import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  sanitizeVideoSourceInfo,
  classifyPlaybackError,
  shouldFallbackToBundledDemo,
  createVideoDiagnosticEvent,
} from '../lib/video/diagnostics';
import {
  upsertCartItemList,
  groupCartItemsBySeller,
  calculateCartSummary,
  executeSellerScopedCheckout,
} from '../lib/commerce/cart-logic';
import {
  mergeCatalogProducts,
  mergeCatalogVideos,
  syncCartWithCatalog,
} from '../lib/commerce/catalog-sync';
import {
  buildDemoAiAnswer,
  planMobileShoppingMission,
  analyzeMobileComparison,
} from '../lib/recommendation-engine';
import { validateRegistration } from '../lib/validation/auth-validation';
import {
  MOCK_VIDEOS,
  MOCK_PRODUCTS,
  MOCK_TRUSTLENS_CLAIMS,
  INITIAL_ADDRESSES,
  INITIAL_SELLER_PRODUCTS,
  INITIAL_SELLER_VIDEOS,
} from '../lib/mocks/catalog';

test('Video source sanitizer redacts signed query tokens and detects format', () => {
  const signed = sanitizeVideoSourceInfo(
    'https://cdn.smartshop.vn/media/clip.mp4?token=secret123&expires=999999',
    { isDemoPlaceholder: true }
  );
  assert.equal(signed.sourceType, 'backend_signed');
  assert.equal(signed.sanitizedHost, 'cdn.smartshop.vn');
  assert.equal(signed.format, 'mp4');

  const bundled = sanitizeVideoSourceInfo(42);
  assert.equal(bundled.sourceType, 'bundled_asset');
  assert.equal(bundled.format, 'local-mp4');

  const diag = createVideoDiagnosticEvent({
    videoId: 'vid-01',
    source: 'https://secret.example.com/v.mp4?token=abc',
    playerState: 'error',
    errorMessage: 'HTTP 403 Forbidden at https://secret.example.com/v.mp4?token=abc',
    retryCount: 1,
    platform: 'android',
  });
  assert.equal(diag.errorCategory, 'http_403_expired');
  assert.ok(!diag.errorMessage.includes('token=abc'));
});

test('Fallback triggers only for Demo placeholder and never masks real Backend playback', () => {
  assert.equal(classifyPlaybackError('HTTP 403 source error'), 'http_403_expired');
  assert.equal(classifyPlaybackError('Video decoder codec unsupported'), 'codec_or_format');

  assert.equal(
    shouldFallbackToBundledDemo({
      isDemoPlaceholder: true,
      alreadyUsingFallback: false,
      hasBundledFallback: true,
    }),
    true
  );
  assert.equal(
    shouldFallbackToBundledDemo({
      isDemoPlaceholder: false,
      alreadyUsingFallback: false,
      hasBundledFallback: true,
    }),
    false
  );
});

test('Bundled CC0 MP4 asset exists with valid fastStart H.264/AAC atoms and claims fit duration', () => {
  const mobileRoot = fs.existsSync(path.resolve('package.json'))
    ? path.resolve('.')
    : path.resolve('apps', 'mobile');
  const assetPath = path.join(mobileRoot, 'assets', 'videos', 'demo-cc0-fallback.mp4');
  assert.ok(fs.existsSync(assetPath), `Bundled fallback MP4 must exist at ${assetPath}`);
  const buf = fs.readFileSync(assetPath);
  const latin = buf.toString('latin1');
  const moovIdx = latin.indexOf('moov');
  const mdatIdx = latin.indexOf('mdat');
  assert.ok(latin.includes('ftyp'), 'Must be MP4 container');
  assert.ok(moovIdx > 0 && mdatIdx > moovIdx, 'Must have fastStart moov before mdat');
  assert.ok(latin.includes('avc1'), 'Must contain H.264 video track');
  assert.ok(latin.includes('mp4a'), 'Must contain AAC audio track');

  for (const vid of MOCK_VIDEOS) {
    assert.ok(
      !vid.playback_url.includes('commondatastorage.googleapis.com'),
      `${vid.id} must not point to disabled 403 GCS bucket`
    );
    const maxSec = (vid.duration_ms ?? 0) / 1000;
    assert.ok(maxSec > 0);
    const claims = MOCK_TRUSTLENS_CLAIMS.filter((c) => c.videoId === vid.id);
    for (const c of claims) {
      assert.ok(
        c.timestampSeconds >= 0 && c.timestampSeconds <= maxSec,
        `Claim ${c.id} (${c.timestampSeconds}s) exceeds ${vid.id} duration (${maxSec}s)`
      );
    }
  }
});

test('Cart operations enforce unique IDs on burst adds, stock limits, and Seller-scoped idempotency', () => {
  let seq = 0;
  const nextId = () => `ci-test-${++seq}`;
  const inStockA = MOCK_PRODUCTS.find((p) => p.id === 'prod-01')!;
  const inStockB = MOCK_PRODUCTS.find((p) => p.id === 'prod-03')!;
  const otherShop = MOCK_PRODUCTS.find((p) => p.id === 'prod-02')!;
  const outOfStock = MOCK_PRODUCTS.find((p) => !p.in_stock)!;

  let cart = upsertCartItemList([], inStockA, 1, nextId).items;
  cart = upsertCartItemList(cart, inStockB, 2, nextId).items;
  cart = upsertCartItemList(cart, otherShop, 1, nextId).items;
  const rejected = upsertCartItemList(cart, outOfStock, 1, nextId);

  assert.equal(rejected.added, false);
  assert.equal(cart.length, 3);
  assert.equal(new Set(cart.map((c) => c.id)).size, 3);

  // Quantity clamping max 10
  cart = upsertCartItemList(cart, inStockA, 25, nextId).items;
  assert.equal(cart.find((c) => c.product_id === inStockA.id)?.quantity, 10);

  const groups = groupCartItemsBySeller(cart);
  assert.equal(groups.length, 2);

  const summary = calculateCartSummary(cart, 500000);
  assert.equal(summary.overBudget, true);
  assert.equal(summary.remainingBudgetVnd, 0);

  // Seller-scoped idempotent checkout removes only shop-01 and prevents duplicate order on same key
  const keyMap = new Map<string, string>();
  const first = executeSellerScopedCheckout({
    cartItems: cart,
    shopId: 'shop-01',
    address: INITIAL_ADDRESSES[0],
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-v6-001',
    submittedKeyMap: keyMap,
    orderIdFactory: () => 'order-v6-1',
  });
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.deduplicated, false);
    assert.equal(first.nextCartItems.length, 1);
    assert.equal(first.nextCartItems[0].shop_id, 'shop-02');
  }

  const duplicate = executeSellerScopedCheckout({
    cartItems: first.ok ? first.nextCartItems : cart,
    shopId: 'shop-01',
    address: INITIAL_ADDRESSES[0],
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-v6-001',
    submittedKeyMap: keyMap,
    orderIdFactory: () => 'order-v6-2',
  });
  assert.equal(duplicate.ok, true);
  if (duplicate.ok) {
    assert.equal(duplicate.deduplicated, true);
    assert.equal(duplicate.orderId, 'order-v6-1');
  }
});

test('Registration validation catches short name, bad email, weak password, and mismatch', () => {
  assert.ok(validateRegistration({ name: 'A', email: 'a@b.vn', password: '12345678', confirm: '12345678' }));
  assert.ok(validateRegistration({ name: 'An', email: 'bad-email', password: '12345678', confirm: '12345678' }));
  assert.ok(validateRegistration({ name: 'An', email: 'a@b.vn', password: '123', confirm: '123' }));
  assert.ok(validateRegistration({ name: 'An', email: 'a@b.vn', password: '12345678', confirm: '87654321' }));
  assert.equal(validateRegistration({ name: 'Minh Anh', email: 'a@b.vn', password: '12345678', confirm: '12345678' }), null);
});

test('Seller catalog/video mutations sync cleanly across Storefront, AI helpers, Cart and block stale checkout', () => {
  const modifiedSellerProducts = INITIAL_SELLER_PRODUCTS.map((p) => {
    if (p.id === 'prod-01') {
      return { ...p, price_amount: '420000', stock_quantity: 0, in_stock: false };
    }
    if (p.id === 'prod-03') {
      return { ...p, status: 'hidden' as const };
    }
    return p;
  });

  const merged = mergeCatalogProducts(MOCK_PRODUCTS, modifiedSellerProducts);
  // Hidden prod-03 must disappear from visible storefront list, but exist in full lookup
  assert.equal(merged.visibleProducts.some((p) => p.id === 'prod-03'), false);
  assert.equal(merged.allProducts.some((p) => p.id === 'prod-03'), true);

  const syncedProd01 = merged.visibleProducts.find((p) => p.id === 'prod-01')!;
  assert.equal(syncedProd01.price_amount, '420000');
  assert.equal(syncedProd01.in_stock, false);

  // AI helpers use synced visible catalog instead of raw MOCK_PRODUCTS
  const aiRes = buildDemoAiAnswer('tai nghe', null, merged.visibleProducts);
  assert.equal(aiRes.products.some((p) => p.id === 'prod-01'), false);
  const compareRes = analyzeMobileComparison(['prod-01', 'prod-03'], null, merged.visibleProducts);
  assert.equal(compareRes.items.length, 1);
  const planRes = planMobileShoppingMission({
    missionText: 'tôi cần đồng hồ',
    budgetVnd: null,
    mustHaveRequirements: [],
    catalog: merged.visibleProducts,
  });
  assert.ok(planRes.unfulfilledNeeds.length > 0);

  // Cart item availability updates and checkout rejects out-of-stock/unavailable items
  let seq = 0;
  const cartBefore = upsertCartItemList([], MOCK_PRODUCTS[0], 1, () => `ci-sync-${++seq}`).items;
  const cartAfter = syncCartWithCatalog(cartBefore, merged);
  assert.equal(cartAfter[0].availability, 'out_of_stock');
  assert.equal(cartAfter[0].product?.price_amount, '420000');

  const blockedCheckout = executeSellerScopedCheckout({
    cartItems: cartAfter,
    shopId: 'shop-01',
    address: INITIAL_ADDRESSES[0],
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-blocked-001',
    submittedKeyMap: new Map(),
    orderIdFactory: () => 'order-blocked',
  });
  assert.equal(blockedCheckout.ok, false);

  // Seller video visibility & product linking propagate to feed
  const modifiedVideos = INITIAL_SELLER_VIDEOS.map((v, idx) =>
    idx === 0 ? { ...v, is_public: false } : { ...v, product_ids: ['prod-01', 'prod-09'] }
  );
  const mergedVideos = mergeCatalogVideos(MOCK_VIDEOS, modifiedVideos);
  assert.equal(mergedVideos.some((v) => v.id === INITIAL_SELLER_VIDEOS[0].id), false);
});
