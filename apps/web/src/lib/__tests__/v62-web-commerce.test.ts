import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWebStorageKey,
  countWebCartUnits,
  deserializeWebDemoState,
  executeWebSelectedCheckout,
  resolveWebCheckoutSelection,
  serializeWebDemoState,
  setWebCartProductAbsoluteQty,
  shouldIgnoreVideoHotkeyTarget,
  updateWebCartItemQty,
  upsertWebCartItem,
} from '../commerce-store';
import { filterAndRankWebProducts, validateWebPriceRange } from '../search-filter';
import { buildComparisonAnalysis } from '../comparison-helper';
import { MOCK_ADDRESSES, MOCK_ORDER_DETAILS, MOCK_PRODUCT_CARDS, MOCK_PRODUCTS } from '../mocks/index';
import type { CartItem } from '../types';

test('W01: Web unified cart updates badge count across Product -> Video -> Cart -> Empty & honors ceiling 10', () => {
  const prod01 = MOCK_PRODUCT_CARDS[0];
  const prod02 = MOCK_PRODUCT_CARDS[1];
  let seq = 0;
  const nextId = () => `wci-t-${++seq}`;

  let cart: CartItem[] = [];
  assert.equal(countWebCartUnits(cart), 0);

  // Add 2 from Product detail -> badge = 2
  const a1 = upsertWebCartItem(cart, prod01, 2, nextId);
  assert.equal(a1.ok, true);
  cart = a1.items;
  assert.equal(countWebCartUnits(cart), 2);

  // Add 1 from Video -> badge = 3
  const a2 = upsertWebCartItem(cart, prod02, 1, nextId);
  assert.equal(a2.ok, true);
  cart = a2.items;
  assert.equal(countWebCartUnits(cart), 3);

  // Decrease 1 on Cart -> badge = 2
  cart = updateWebCartItemQty(cart, a1.cartItemId!, 1);
  assert.equal(countWebCartUnits(cart), 2);

  // Remove all -> badge = 0
  cart = updateWebCartItemQty(cart, a1.cartItemId!, 0);
  cart = updateWebCartItemQty(cart, a2.cartItemId!, 0);
  assert.equal(countWebCartUnits(cart), 0);

  // Ceiling 10 -> LIMIT_REACHED
  const capped = setWebCartProductAbsoluteQty(cart, prod01, 10, nextId);
  const over = upsertWebCartItem(capped.items, prod01, 1, nextId);
  assert.equal(over.ok, false);
  assert.equal(over.reason, 'LIMIT_REACHED');
});

test('W02: Web partial checkout removes ONLY purchased cart_item_id, persists across reload (F5), recovers from corrupted storage', () => {
  const prod01 = MOCK_PRODUCT_CARDS.find((p) => p.id === 'prod-01')!; // shop-01
  const prod03 = MOCK_PRODUCT_CARDS.find((p) => p.id === 'prod-03')!; // shop-01
  const prod02 = MOCK_PRODUCT_CARDS.find((p) => p.id === 'prod-02')!; // shop-02

  const initialCart: CartItem[] = [
    { id: 'w-a', product_id: prod01.id, shop_id: 'shop-01', quantity: 1, availability: 'available', product: prod01 },
    { id: 'w-b', product_id: prod03.id, shop_id: 'shop-01', quantity: 1, availability: 'available', product: prod03 },
    { id: 'w-c', product_id: prod02.id, shop_id: 'shop-02', quantity: 2, availability: 'available', product: prod02 },
  ];

  // Checkout ONLY w-a (prod-01)
  const sel = resolveWebCheckoutSelection(initialCart, ['w-a']);
  assert.equal(sel.ok, true);
  assert.equal(sel.validItems.length, 1);

  const res = executeWebSelectedCheckout({
    cartItems: initialCart,
    selectedCartItemIds: ['w-a'],
    address: MOCK_ADDRESSES[0],
    paymentMethod: 'demo_cod',
    idempotencyKey: 'web-idem-1',
    submittedKeyMap: new Map(),
    orderIdFactory: () => 'order-web-fresh-1',
  });

  assert.equal(res.ok, true);
  assert.equal(res.orderId, 'order-web-fresh-1');
  assert.deepEqual(
    res.nextCartItems.map((i) => i.id),
    ['w-b', 'w-c']
  );

  // Persist & reload (F5 simulation)
  const serialized = serializeWebDemoState({
    cartItems: res.nextCartItems,
    orders: [res.newOrder!, ...Object.values(MOCK_ORDER_DETAILS)],
  });
  // Storage key scoped by mode + accountId
  assert.equal(buildWebStorageKey('demo', 'cust-01'), 'smartshop_web_demo_v2_cust-01');

  const reloaded = deserializeWebDemoState({
    raw: serialized,
    catalog: MOCK_PRODUCT_CARDS,
    defaultOrders: Object.values(MOCK_ORDER_DETAILS),
    defaultAddress: MOCK_ADDRESSES[0],
  });
  assert.equal(reloaded.recoveredFromCorruption, false);
  assert.deepEqual(
    reloaded.cartItems.map((i) => i.id),
    ['w-b', 'w-c']
  );
  // Newly placed order opens cleanly by ID after F5!
  const foundOrder = reloaded.orders.find((o) => o.id === 'order-web-fresh-1');
  assert.ok(foundOrder);
  assert.equal(foundOrder.items[0].product_id, prod01.id);

  // Corrupted storage recovers cleanly without crashing
  const corrupted = deserializeWebDemoState({
    raw: '{broken json',
    catalog: MOCK_PRODUCT_CARDS,
    defaultOrders: Object.values(MOCK_ORDER_DETAILS),
    defaultAddress: MOCK_ADDRESSES[0],
  });
  assert.equal(corrupted.recoveredFromCorruption, true);
  assert.equal(corrupted.cartItems.length, 0);
});

test('W03: Video hotkey guard ignores Space/Arrow when focus is on button/link/input or dialog is open', () => {
  assert.equal(shouldIgnoreVideoHotkeyTarget({ tagName: 'BUTTON' }, false), true);
  assert.equal(shouldIgnoreVideoHotkeyTarget({ tagName: 'A' }, false), true);
  assert.equal(shouldIgnoreVideoHotkeyTarget({ tagName: 'INPUT' }, false), true);
  assert.equal(shouldIgnoreVideoHotkeyTarget({ tagName: 'TEXTAREA' }, false), true);
  assert.equal(shouldIgnoreVideoHotkeyTarget({ tagName: 'SELECT' }, false), true);
  assert.equal(shouldIgnoreVideoHotkeyTarget({ tagName: 'DIV', isContentEditable: true }, false), true);
  assert.equal(shouldIgnoreVideoHotkeyTarget({ tagName: 'DIV' }, true), true);
  assert.equal(shouldIgnoreVideoHotkeyTarget({ tagName: 'DIV' }, false), false);
});

test('Web T01 & T02: Vietnamese diacritic-insensitive search & truthful VND compare delta', () => {
  const res = filterAndRankWebProducts(MOCK_PRODUCTS, { query: 'ao thun' });
  assert.ok(res.items.some((p) => p.name.includes('Áo Thun Cotton Organic Premium')));

  const badPrice = validateWebPriceRange('800000', '200000');
  assert.equal(badPrice.valid, false);

  const cmp = buildComparisonAnalysis({
    productIds: ['prod-01', 'prod-03'],
    budgetLimitVnd: 500000,
    requirements: [],
  });
  assert.equal(cmp.decision.isCrossCategory, false);
  assert.equal(cmp.rows[0].budgetFitLabel, 'Còn 51.000 ₫');
  assert.equal(cmp.rows[1].budgetFitLabel, 'Vượt 790.000 ₫');
});
