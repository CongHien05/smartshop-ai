import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MOCK_PRODUCTS } from '../lib/mocks/catalog';
import {
  executeSellerScopedCheckout,
  parseVndInteger,
} from '../lib/commerce/cart-logic';
import type { Address, CartItem } from '../lib/types';

const MOBILE_ROOT = fs.existsSync(path.resolve('package.json'))
  ? path.resolve('.')
  : path.resolve('apps', 'mobile');
const SRC_ROOT = path.join(MOBILE_ROOT, 'src');

const TEST_ADDRESS: Address = {
  id: 'addr-fixture-1',
  recipient_name: 'Nguyễn Minh Anh',
  recipient_phone: '0901234567',
  address_text: '123 Lê Lợi, Quận 1, TP.HCM',
};

function buildFixtureCart(): CartItem[] {
  const getProd = (id: string) => {
    const found = MOCK_PRODUCTS.find((p) => p.id === id);
    if (!found) throw new Error(`Missing fixture product ${id}`);
    return found;
  };
  const specs: { id: string; productId: string; shopId: string; qty: number; unitVnd: number }[] = [
    { id: 'ci-fix-01', productId: 'prod-01', shopId: 'shop-01', qty: 1, unitVnd: 449000 },
    { id: 'ci-fix-03', productId: 'prod-03', shopId: 'shop-01', qty: 1, unitVnd: 1290000 },
    { id: 'ci-fix-02', productId: 'prod-02', shopId: 'shop-02', qty: 2, unitVnd: 159000 },
    { id: 'ci-fix-09', productId: 'prod-09', shopId: 'shop-01', qty: 1, unitVnd: 299000 },
  ];
  return specs.map((s) => {
    const product = getProd(s.productId);
    assert.equal(parseVndInteger(product.price_amount), s.unitVnd);
    assert.equal(product.shop_id, s.shopId);
    return {
      id: s.id,
      product_id: s.productId,
      shop_id: s.shopId,
      quantity: s.qty,
      availability: 'available',
      product,
    };
  });
}

function summarizeCart(items: CartItem[]) {
  return {
    lines: items.length,
    units: items.reduce((s, i) => s + i.quantity, 0),
    itemsVnd: items.reduce((s, i) => s + parseVndInteger(i.product!.price_amount) * i.quantity, 0),
  };
}

test('V6.3-C1: Fixtures 4 checkout runs — single item, multi same-seller, explicit empty [], and cross-shop rejection', () => {
  const initialCart = buildFixtureCart();
  assert.deepEqual(summarizeCart(initialCart), { lines: 4, units: 5, itemsVnd: 2356000 });

  // Run 1: buy only prod-01 -> order 449.000, remaining 3 lines / 4 units / 1.907.000
  const run1 = executeSellerScopedCheckout({
    cartItems: buildFixtureCart(),
    shopId: 'shop-01',
    selectedCartItemIds: ['ci-fix-01'],
    address: TEST_ADDRESS,
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-run1',
    submittedKeyMap: new Map(),
    orderIdFactory: () => 'ord-run1',
  });
  assert.equal(run1.ok, true);
  if (run1.ok) {
    assert.equal(run1.newOrder?.total_amount, '449000');
    assert.deepEqual(summarizeCart(run1.nextCartItems), { lines: 3, units: 4, itemsVnd: 1907000 });
    assert.deepEqual(
      run1.nextCartItems.map((i) => i.product_id),
      ['prod-03', 'prod-02', 'prod-09']
    );
  }

  // Run 2: buy prod-01 + prod-09 (same shop-01) -> order 748.000, remaining 2 lines / 3 units / 1.608.000
  const run2 = executeSellerScopedCheckout({
    cartItems: buildFixtureCart(),
    shopId: 'shop-01',
    selectedCartItemIds: ['ci-fix-01', 'ci-fix-09'],
    address: TEST_ADDRESS,
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-run2',
    submittedKeyMap: new Map(),
    orderIdFactory: () => 'ord-run2',
  });
  assert.equal(run2.ok, true);
  if (run2.ok) {
    assert.equal(run2.newOrder?.total_amount, '748000');
    assert.deepEqual(summarizeCart(run2.nextCartItems), { lines: 2, units: 3, itemsVnd: 1608000 });
    assert.deepEqual(
      run2.nextCartItems.map((i) => i.product_id),
      ['prod-03', 'prod-02']
    );
  }

  // Run 3: explicit empty selectedCartItemIds: [] MUST reject (never fall back to whole shop!)
  const run3 = executeSellerScopedCheckout({
    cartItems: buildFixtureCart(),
    shopId: 'shop-01',
    selectedCartItemIds: [],
    address: TEST_ADDRESS,
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-run3',
    submittedKeyMap: new Map(),
    orderIdFactory: () => 'ord-run3',
  });
  assert.equal(run3.ok, false);

  // Run 4: cross-shop prod-01 (shop-01) + prod-02 (shop-02) MUST reject cleanly
  const run4 = executeSellerScopedCheckout({
    cartItems: buildFixtureCart(),
    shopId: 'shop-01',
    selectedCartItemIds: ['ci-fix-01', 'ci-fix-02'],
    address: TEST_ADDRESS,
    paymentMethod: 'demo_cod',
    idempotencyKey: 'idem-run4',
    submittedKeyMap: new Map(),
    orderIdFactory: () => 'ord-run4',
  });
  assert.equal(run4.ok, false);
});

test('V6.3-Contract & Video Resume guardrails: POST /checkout returns 200 and VideoPlayerSurface blocks pre-restore 0s overwrite', () => {
  const checkoutSrc = fs.readFileSync(path.join(SRC_ROOT, 'app', 'checkout', 'index.tsx'), 'utf8');
  assert.ok(checkoutSrc.includes("'200 Thành công'"), 'Checkout Demo simulator must label POST /checkout success as 200');
  assert.ok(!checkoutSrc.includes('retryIndex > 0 ? 200 : 201'), 'POST /checkout must return 200 on first attempt too');

  const surfaceSrc = fs.readFileSync(path.join(SRC_ROOT, 'components', 'video', 'VideoPlayerSurface.tsx'), 'utf8');
  assert.ok(surfaceSrc.includes('pendingRestoreSecRef'), 'VideoPlayerSurface must snapshot saved resume sec before 0s ticks');
  assert.ok(
    surfaceSrc.includes('if (!isActiveRef.current) return;') &&
      surfaceSrc.includes('if (!restoredPositionRef.current)'),
    'VideoPlayerSurface must ignore inactive & pre-restore timeUpdate ticks'
  );

  const videoScreenSrc = fs.readFileSync(path.join(SRC_ROOT, 'app', '(tabs)', 'video.tsx'), 'utf8');
  assert.ok(videoScreenSrc.includes('programmaticScrollUntilRef'), 'VideoFeedScreen must guard programmatic Web scroll restore');
  assert.ok(videoScreenSrc.includes('onWheel'), 'VideoFeedScreen must support debounced mouse wheel switching on Web');
});
