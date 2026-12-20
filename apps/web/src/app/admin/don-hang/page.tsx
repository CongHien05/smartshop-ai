'use client';

import { useState } from 'react';
import { useBusinessQuery } from '@/lib/api/use-business-query';

import { formatVND, formatDate, orderStatusLabel, orderStatusColor, paymentMethodLabel } from '@/lib/utils';
import { Badge } from '@/components/ui';
import type { OrderSummary as Order, Page } from '@/lib/types';

type OrderStatus = Order['status'];

const STATUS_TABS: { key: 'all' | OrderStatus; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'confirmed', label: 'Đã xác nhận' },
  { key: 'shipping', label: 'Đang giao' },
  { key: 'delivered', label: 'Đã giao' },
  { key: 'cancelled', label: 'Đã hủy' },
];

export default function AdminOrdersPage() {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');

  const initial = useBusinessQuery<Page<Order>>('/admin/orders');
  const orders = initial.data?.items ?? [];
  const filtered = statusFilter === 'all'
    ? orders
    : orders.filter((o) => o.status === statusFilter);

  if (initial.loading || initial.error) return <p className="p-6" role="status">{initial.error ?? 'Đang tải…'}</p>;
  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Theo dõi đơn hàng</h1>
        <p className="text-sm text-[var(--color-muted)] mt-1">{orders.length} đơn hàng</p>
      </div>

      {/* Status tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-6 overflow-x-auto w-fit max-w-full">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setStatusFilter(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              statusFilter === tab.key
                ? 'bg-white text-[var(--color-text)] shadow-sm'
                : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">
                <th className="px-5 py-3 text-left">Mã đơn</th>
                <th className="px-5 py-3 text-left">Cửa hàng</th>
                <th className="px-5 py-3 text-left">Trạng thái</th>
                <th className="px-5 py-3 text-left">Thanh toán</th>
                <th className="px-5 py-3 text-right">Tổng tiền</th>
                <th className="px-5 py-3 text-left">Ngày đặt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-[var(--color-muted)]">
                    Không có đơn hàng nào.
                  </td>
                </tr>
              ) : (
                filtered.map((order) => (
                  <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-4 font-mono text-xs text-[var(--color-muted)]">
                      #{order.id.slice(0, 8)}
                    </td>
                    <td className="px-5 py-4 text-[var(--color-text)]">
                      {order.shop_id}
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={orderStatusColor(order.status) as 'default' | 'success' | 'warning' | 'error' | 'info'}>
                        {orderStatusLabel(order.status)}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-[var(--color-muted)]">
                      {paymentMethodLabel(order.payment_method)}
                    </td>
                    <td className="px-5 py-4 text-right font-semibold text-[var(--color-text)]">
                      {formatVND(order.total_amount)}
                    </td>
                    <td className="px-5 py-4 text-[var(--color-muted)]">
                      {formatDate(order.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
