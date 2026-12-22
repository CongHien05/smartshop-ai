'use client';

import { useState } from 'react';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { requestBusiness } from '@/lib/api/commerce';

import { formatVND, formatDate, orderStatusLabel, orderStatusColor } from '@/lib/utils';
import { Button, Badge, Dialog } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import type { OrderSummary as Order, Page } from '@/lib/types';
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
  const initial = useBusinessQuery<Page<Order>>('/seller/orders');
  const [changed, setOrders] = useState<Order[]>();
  const orders = changed ?? initial.data?.items ?? [];
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [confirmDialog, setConfirmDialog] = useState<{
    orderId: string;
    transition: Transition;
  } | null>(null);
  const [processing, setProcessing] = useState(false);
  const { addToast: showToast } = useToast();

  const filtered = statusFilter === 'all' ? orders : orders.filter((o) => o.status === statusFilter);

  const getTransition = (status: OrderStatus): Transition | undefined =>
    TRANSITIONS.find((t) => t.from === status);

  const handleTransition = async () => {
    if (!confirmDialog) return;
    setProcessing(true);
    try {
      const { orderId, transition } = confirmDialog;
      const updated = await requestBusiness<{ status: OrderStatus }>('/seller/orders/' + encodeURIComponent(orderId), {
        method: 'PATCH', body: { status: transition.to },
      });
      setOrders(orders.map(o => o.id === orderId ? { ...o, status: updated.status } : o));
      notifySellerOrderChanged();
      showToast('Đã cập nhật đơn hàng.', 'success');
      setConfirmDialog(null);
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Không thể cập nhật đơn hàng.', 'error');
    } finally { setProcessing(false); }
  };

  if (initial.loading || initial.error) return <p className="p-6" role="status">{initial.error ?? 'Đang tải…'}</p>;
  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Đơn hàng</h1>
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
                <th className="px-5 py-3 text-left">Ngày đặt</th>
                <th className="px-5 py-3 text-left">Trạng thái</th>
                <th className="px-5 py-3 text-right">Tổng tiền</th>
                <th className="px-5 py-3 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-[var(--color-muted)]">
                    Không có đơn hàng nào.
                  </td>
                </tr>
              ) : (
                filtered.map((order) => {
                  const transition = getTransition(order.status);
                  return (
                    <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-4">
                        <span className="font-mono text-xs text-[var(--color-muted)]">
                          #{order.id.slice(0, 8)}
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
                        {transition && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setConfirmDialog({ orderId: order.id, transition })}
                          >
                            {transition.label}
                          </Button>
                        )}
                        {!transition && order.status !== 'cancelled' && (
                          <span className="text-xs text-[var(--color-muted)]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirm transition dialog */}
      <Dialog
        open={!!confirmDialog}
        onClose={() => setConfirmDialog(null)}
        title="Xác nhận thay đổi trạng thái"
      >
        <p className="text-sm text-[var(--color-muted)] mb-6">
          Bạn có chắc muốn chuyển đơn hàng sang trạng thái{' '}
          <span className="font-semibold text-[var(--color-text)]">
            {confirmDialog ? orderStatusLabel(confirmDialog.transition.to) : ''}
          </span>
          ? Hành động này không thể hoàn tác.
        </p>
        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={() => setConfirmDialog(null)} disabled={processing}>
            Hủy
          </Button>
          <Button onClick={handleTransition} loading={processing}>
            Xác nhận
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
