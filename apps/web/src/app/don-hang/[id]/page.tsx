"use client";

import React, { useMemo, useState, Suspense } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { requestBusiness } from '@/lib/api/commerce';
import { formatShopFallbackName, useShopDirectory } from '@/lib/api/shop-directory';
import { OrderReviewForm } from '@/components/ui/ProductReviews';
import { formatVND, formatDateTime, orderStatusLabel, paymentMethodLabel } from '@/lib/utils';
import { Button, Dialog, Badge } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import { PageShellFallback } from '@/components/ui/PageState';
import type { OrderStatus, OrderDetail } from '@/lib/types';

const statusVariant: Record<OrderStatus, 'default' | 'warning' | 'info' | 'primary' | 'success' | 'error'> = {
  pending: 'warning', confirmed: 'info', shipping: 'primary', delivered: 'success', cancelled: 'default',
};

function OrderDetailContent() {
  const params = useParams<{ id: string }>();
  const { success, error } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  const initial = useBusinessQuery<OrderDetail>('/orders/' + encodeURIComponent(params.id));
  const order = initial.data;
  const orderShopId = order?.shop_id ?? '';
  const shopIds = useMemo(() => (orderShopId ? [orderShopId] : []), [orderShopId]);
  const shopDirectory = useShopDirectory(shopIds);

  if (initial.loading || initial.error || !order) {
    return (
      <PageShellFallback
        loading={initial.loading}
        error={initial.error}
        loadingText="Đang tải chi tiết đơn hàng…"
        onRetry={initial.retry}
      />
    );
  }

  const status = cancelled ? 'cancelled' : order.status;
  const shopName = formatShopFallbackName(order.shop_id, shopDirectory[order.shop_id]?.name);
  const total = order.items.reduce((sum, i) => sum + Number(i.unit_price) * Number(i.quantity), 0);

  async function handleCancel() {
    setCancelling(true);
    try {
      await requestBusiness('/orders/' + encodeURIComponent(params.id) + '/cancel', { method: 'PATCH' });
      setCancelled(true);
      setConfirmOpen(false);
      success('Đơn hàng đã được hủy.');
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'Không thể hủy đơn hàng.');
    } finally { setCancelling(false); }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-2xl w-full px-4 py-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-slate-500">
          <Link href="/" className="hover:text-indigo-600 transition">Trang chủ</Link>
          <span aria-hidden="true">/</span>
          <Link href="/don-hang" className="hover:text-indigo-600 transition">Đơn hàng</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-medium">#{order.id.slice(-8).toUpperCase()}</span>
        </nav>

        <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
          <div>
            <h1 className="text-xl font-black text-slate-900">Đơn hàng #{order.id.slice(-8).toUpperCase()}</h1>
            <p className="mt-1 text-sm text-slate-500">Đặt lúc {formatDateTime(order.created_at)}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Cửa hàng:{' '}
              <Link href={`/cua-hang/${order.shop_id}`} className="font-semibold text-indigo-600 hover:underline">
                {shopName}
              </Link>
            </p>
          </div>
          <Badge variant={statusVariant[status]}>{orderStatusLabel(status)}</Badge>
        </div>

        <section className="mb-5 rounded-2xl border border-slate-100 bg-white overflow-hidden" aria-labelledby="items-heading">
          <h2 id="items-heading" className="px-5 py-3.5 border-b border-slate-100 font-bold text-slate-900 text-sm">Sản phẩm đã đặt</h2>
          <div className="divide-y divide-slate-100">
            {order.items.map(item => (
              <div key={item.product_id} className="flex items-center gap-4 px-5 py-4">
                <Link
                  href={`/san-pham/${item.product_id}`}
                  className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 hover:bg-indigo-100 transition"
                >
                  <span className="text-lg font-black text-indigo-400" aria-hidden="true">{item.product_name.charAt(0)}</span>
                </Link>
                <div className="flex-1 min-w-0">
                  <Link href={`/san-pham/${item.product_id}`} className="text-sm font-semibold text-slate-900 hover:text-indigo-600 truncate block">
                    {item.product_name}
                  </Link>
                  <p className="text-xs text-slate-500">× {item.quantity} · {formatVND(item.unit_price)} / sản phẩm</p>
                  {status === 'delivered' && (
                    <div className="mt-2">
                      <OrderReviewForm orderId={order.id} productId={item.product_id} productName={item.product_name} />
                    </div>
                  )}
                </div>
                <p className="text-sm font-black text-slate-900 shrink-0">
                  {formatVND((Number(item.unit_price) * Number(item.quantity)).toString())}
                </p>
              </div>
            ))}
          </div>
          <div className="px-5 py-4 border-t border-slate-100 bg-slate-50 flex justify-between font-black text-slate-900">
            <span>Tổng cộng</span>
            <span className="text-indigo-700">{formatVND(total.toString())}</span>
          </div>
        </section>

        <section className="mb-5 rounded-2xl border border-slate-100 bg-white p-5" aria-labelledby="shipping-heading">
          <h2 id="shipping-heading" className="font-bold text-slate-900 mb-4 text-sm">Thông tin giao hàng</h2>
          <div className="space-y-2 text-sm">
            <div className="flex gap-2"><span className="text-slate-500 w-32 shrink-0">Người nhận:</span><span className="font-medium text-slate-900">{order.shipping.recipient_name}</span></div>
            <div className="flex gap-2"><span className="text-slate-500 w-32 shrink-0">Điện thoại:</span><span className="font-medium text-slate-900">{order.shipping.recipient_phone}</span></div>
            <div className="flex gap-2"><span className="text-slate-500 w-32 shrink-0">Địa chỉ:</span><span className="font-medium text-slate-900">{order.shipping.address_text}</span></div>
            <div className="flex gap-2"><span className="text-slate-500 w-32 shrink-0">Thanh toán:</span><span className="font-medium text-slate-900">{paymentMethodLabel(order.payment_method)}</span></div>
          </div>
        </section>

        <div className="flex flex-wrap gap-3 justify-between items-center">
          <Link href="/don-hang" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-indigo-600 transition">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Quay lại danh sách
          </Link>
          {status === 'pending' && !cancelled && (
            <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)}>Hủy đơn hàng</Button>
          )}
        </div>

        <Dialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          title="Xác nhận hủy đơn hàng"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(false)}>Không, giữ lại</Button>
              <Button variant="danger" size="sm" loading={cancelling} onClick={handleCancel}>Xác nhận hủy</Button>
            </>
          }
        >
          <p className="text-sm text-slate-700">Bạn có chắc muốn hủy đơn hàng <strong>#{order.id.slice(-8).toUpperCase()}</strong> không? Hành động này không thể hoàn tác.</p>
        </Dialog>
      </main>
      <Footer />
    </div>
  );
}

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<PageShellFallback loading={true} loadingText="Đang tải đơn hàng…" />}>
      <OrderDetailContent />
    </Suspense>
  );
}
