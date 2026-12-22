import assert from 'node:assert/strict';
import test from 'node:test';
import type { OrderDetail, OrderStatus } from '../lib/types';
import { mergeBuyerOrders } from '../lib/commerce/order-state';

function order(status: OrderStatus): OrderDetail {
  return {
    id: 'one', shop_id: 'shop', status, payment_method: 'demo_cod',
    created_at: '2026-12-22T06:00:00Z', total_amount: '49000', currency: 'VND',
    items: [], shipping: { recipient_name: 'QA', recipient_phone: '', address_text: '' },
  };
}

test('late list or commerce reads preserve a newer detail and terminal eligibility', () => {
  const delivered = mergeBuyerOrders([order('shipping')], [order('delivered')]);
  assert.deepEqual(mergeBuyerOrders(delivered, [order('confirmed')]), [order('delivered')]);
  const cancelled = mergeBuyerOrders([order('pending')], [order('cancelled')]);
  assert.deepEqual(mergeBuyerOrders(cancelled, [order('pending')]), [order('cancelled')]);
});

test('focused detail updates the existing order once and keeps other orders', () => {
  const other = { ...order('pending'), id: 'other' };
  const result = mergeBuyerOrders([other, order('pending')], [order('confirmed'), order('shipping')]);
  assert.deepEqual(result, [other, order('shipping')]);
});
