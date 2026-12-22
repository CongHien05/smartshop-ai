import type { OrderDetail, OrderStatus } from '../types';

const stage: Record<OrderStatus, number> = { pending: 0, confirmed: 1, shipping: 2, delivered: 3, cancelled: 3 };

// A slower commerce reload can finish after the focused detail read.
export function mergeBuyerOrders(previous: OrderDetail[], incoming: OrderDetail[]): OrderDetail[] {
  const orders = new Map(previous.map(order => [order.id, order]));
  for (const order of incoming) {
    const saved = orders.get(order.id);
    if (!saved || saved.status === order.status || stage[order.status] > stage[saved.status]) {
      orders.set(order.id, order);
    }
  }
  return Array.from(orders.values()).sort((a, b) => b.created_at.localeCompare(a.created_at));
}
