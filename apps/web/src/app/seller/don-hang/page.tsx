'use client';

import { useState } from 'react';
import { hasActiveOrders, useOrderQuery } from '@/lib/api/order-refresh';
import { requestBusiness } from '@/lib/api/commerce';

import { formatVND, formatDate, orderStatusLabel, orderStatusColor } from '@/lib/utils';
import { Button, Badge, Dialog } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import type { OrderSummary as Order, Page, SellerOrderDetail } from '@/lib/types';
import { notifySellerOrderChanged } from '@/components/management/Analytics';

type OrderStatus = Order['status'];

const STATUS_TABS: { key: 'all' | OrderStatus; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'confirmed', label: 'Đã xác nhận' },
  { key: 'shipping', label: 'Đang giao' },
  { key: 'delivered', label: 'Đã giao' },
  { key: 'cancelled', label: 'Đã hủy' },
];

type Transition = {
  from: OrderStatus;
  to: OrderStatus;
  label: string;
};

const TRANSITIONS: Transition[] = [
  { from: 'pending', to: 'confirmed', label: 'Xác nhận đơn' },
  { from: 'confirmed', to: 'shipping', label: 'Bắt đầu giao' },
  { from: 'shipping', to: 'delivered', label: 'Đã giao hàng' },
];

export default function SellerOrdersPage() {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const path = '/seller/orders' + (statusFilter === 'all' ? '' : '?status=' + statusFilter);
  const initial = useOrderQuery<Page<Order>>(path, hasActiveOrders);
  const orders = initial.data?.items ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const { addToast: showToast } = useToast();

  const detail = useOrderQuery<SellerOrderDetail>(
    selectedId ? '/seller/orders/' + encodeURIComponent(selectedId) : null,
  );
  const selected = detail.data;
  const transition = selected && TRANSITIONS.find(t => t.from === selected.status);
  const closeDetail = () => { if (!processing) setSelectedId(null); };

  const handleTransition = async () => {
    if (!selected || !transition || detail.error || processing) return;
    setProcessing(true);
    try {
      await requestBusiness('/seller/orders/' + encodeURIComponent(selected.id), {
        method: 'PATCH', body: { status: transition.to },
      });
      initial.refresh();
      notifySellerOrderChanged();
      showToast('Đã cập nhật đơn hàng.', 'success');
      setSelectedId(null);
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Không thể cập nhật đơn hàng.', 'error');
      detail.refresh();
    } finally { setProcessing(false); }
  };

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Đơn hàng</h1>
        <p className="text-sm text-[var(--color-muted)] mt-1">{orders.length} đơn hàng</p>
      </div>
      {initial.loading && <p role="status">Đang tải…</p>}
      {initial.error && (
        <div className="mb-4 flex items-center gap-3">
          <p role="status">{initial.error}</p>
          <Button size="sm" variant="outline" onClick={initial.refresh}>Thử lại</Button>
        </div>
      )}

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
                <th className="px-5 py-3 text-left">Ngày đặt</th>
                <th className="px-5 py-3 text-left">Trạng thái</th>
                <th className="px-5 py-3 text-right">Tổng tiền</th>
                <th className="px-5 py-3 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {!initial.data ? null : orders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-[var(--color-muted)]">
                    Không có đơn hàng nào.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                    <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-4">
                        <span className="font-mono text-xs text-[var(--color-muted)]">
                          #{order.id.slice(-8).toUpperCase()}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[var(--color-muted)]">
                        {formatDate(order.created_at)}
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={orderStatusColor(order.status) as 'default' | 'success' | 'warning' | 'error' | 'info'}>
                          {orderStatusLabel(order.status)}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-right font-semibold text-[var(--color-text)]">
                        {formatVND(order.total_amount)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Button size="sm" variant="outline" onClick={() => setSelectedId(order.id)}>
                          Xem chi tiết
                        </Button>
                      </td>
                    </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog
        open={selectedId !== null}
        onClose={closeDetail}
        title={selectedId ? 'Chi tiết đơn #' + selectedId.slice(-8).toUpperCase() : 'Chi tiết đơn hàng'}
        size="lg"
      >
        {detail.loading && <p role="status">Đang tải đơn hàng…</p>}
        {detail.error && (
          <div className="mb-4 flex items-center gap-3">
            <p role="alert">{detail.error}</p>
            <Button size="sm" variant="outline" onClick={detail.refresh}>Thử lại</Button>
          </div>
        )}
        {selected && (
          <div className="mb-6 space-y-4 text-sm">
            <p>{orderStatusLabel(selected.status)} · Tổng tiền <strong>{formatVND(selected.total_amount)}</strong></p>
            <section aria-labelledby="seller-order-items">
              <h3 id="seller-order-items" className="font-semibold">Sản phẩm đã đặt</h3>
              <ul className="divide-y divide-slate-100">
                {selected.items.map(item => (
                  <li key={item.product_id} className="flex justify-between gap-3 py-3">
                    <span>{item.product_name} × {item.quantity}</span>
                    <span className="shrink-0">{formatVND(item.unit_price)} / cái</span>
                  </li>
                ))}
              </ul>
            </section>
            {selected.shipping && (
              <section>
                <h3 className="font-semibold">Thông tin giao hàng</h3>
                <p>{selected.shipping.recipient_name} · {selected.shipping.recipient_phone}</p>
                <p>{selected.shipping.address_text}</p>
              </section>
            )}
          </div>
        )}
        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={closeDetail} disabled={processing}>Đóng</Button>
          {transition && (
            <Button onClick={handleTransition} loading={processing} disabled={Boolean(detail.error)}>
              {transition.label}
            </Button>
          )}
        </div>
      </Dialog>
    </div>
  );
}
