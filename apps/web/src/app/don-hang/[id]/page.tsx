"use client";

import React, { useMemo, useState, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_PRODUCT_CARDS, MOCK_SHOPS } from '@/lib/mocks';
import { formatVND, formatDateTime, orderStatusLabel, paymentMethodLabel } from '@/lib/utils';
import { parseVndInteger } from '@/lib/commerce-store';
import { Button, Dialog, Badge, EmptyState } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import type { OrderStatus } from '@/lib/types';

const statusVariant: Record<OrderStatus, 'default' | 'warning' | 'info' | 'primary' | 'success' | 'error'> = {
  pending: 'warning',
  confirmed: 'info',
  shipping: 'primary',
  delivered: 'success',
  cancelled: 'default',
};

function OrderDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { success, warning } = useToast();
  const { hydrated, getOrderById, cancelOrder, addToCart } = useWebCommerce();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const order = getOrderById(params.id);

  const reorderRows = useMemo(() => {
    if (!order) return [];
    return order.items.map((item) => {
      const currentProd = MOCK_PRODUCT_CARDS.find((p) => p.id === item.product_id);
      const oldPrice = parseVndInteger(item.unit_price);
      const curPrice = currentProd ? parseVndInteger(currentProd.price_amount) : null;
      const available = Boolean(currentProd && currentProd.in_stock);
      return {
        item,
        currentProd,
        available,
        oldPrice,
        curPrice,
        priceDelta: curPrice !== null ? curPrice - oldPrice : 0,
      };
    });
  }, [order]);

  const validReorderRows = reorderRows.filter((r) => r.available && r.currentProd);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 mx-auto max-w-2xl w-full px-4 py-12 lg:px-8">
          <div className="h-44 rounded-2xl bg-slate-100 animate-pulse" />
        </main>
        <Footer />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 mx-auto max-w-2xl w-full px-4 py-16 lg:px-8">
          <EmptyState
            icon={<svg className="w-14 h-14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2" /></svg>}
            title="Không tìm thấy đơn hàng"
            description={`Không tìm thấy đơn hàng #${params.id} trong phiên hiện tại.`}
            action={
              <Link
                href="/don-hang"
                className="inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
              >
                Về danh sách đơn hàng
              </Link>
            }
          />
        </main>
        <Footer />
      </div>
    );
  }

  const shop = MOCK_SHOPS.find((s) => s.id === order.shop_id);
  const total = order.items.reduce(
    (sum, i) => sum + parseVndInteger(i.unit_price) * i.quantity,
    0
  );

  async function handleCancel() {
    if (!order) return;
    setCancelling(true);
    await new Promise((r) => setTimeout(r, 300));
    const ok = cancelOrder(order.id);
    setCancelling(false);
    setConfirmOpen(false);
    if (ok) {
      success('Đơn hàng đã được hủy thành công (Demo).');
    } else {
      warning('Đơn hàng không còn ở trạng thái Chờ xác nhận để hủy.');
    }
  }

  function handleConfirmReorder() {
    let added = 0;
    for (const row of validReorderRows) {
      if (row.currentProd) {
        const res = addToCart(row.currentProd, row.item.quantity);
        if (res.ok) added += 1;
      }
    }
    setReorderOpen(false);
    if (added > 0) {
      success(`Đã thêm ${added} sản phẩm còn hàng vào giỏ theo giá hiện tại.`);
      router.push('/gio-hang');
    } else {
      warning('Không có sản phẩm nào đủ điều kiện thêm vào giỏ hàng.');
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-2xl w-full px-4 py-6 lg:px-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-slate-500">
          <Link href="/" className="hover:text-indigo-600 transition">Trang chủ</Link>
          <span aria-hidden="true">/</span>
          <Link href="/don-hang" className="hover:text-indigo-600 transition">Đơn hàng</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-medium">#{order.id.slice(-8).toUpperCase()}</span>
        </nav>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
          <div>
            <h1 className="text-xl font-black text-slate-900">Đơn hàng #{order.id.slice(-8).toUpperCase()}</h1>
            <p className="mt-1 text-sm text-slate-500">Đặt lúc {formatDateTime(order.created_at)}</p>
            <p className="text-xs text-slate-400 mt-0.5">Cửa hàng: {shop?.name ?? order.shop_id}</p>
          </div>
          <Badge variant={statusVariant[order.status]}>{orderStatusLabel(order.status)}</Badge>
        </div>

        {/* Items */}
        <section className="mb-5 rounded-2xl border border-slate-100 bg-white overflow-hidden" aria-labelledby="items-heading">
          <h2 id="items-heading" className="px-5 py-3.5 border-b border-slate-100 font-bold text-slate-900 text-sm">Sản phẩm đã đặt</h2>
          <div className="divide-y divide-slate-100">
            {order.items.map((item) => (
              <div key={item.product_id} className="flex items-center gap-4 px-5 py-4">
                <div className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0" aria-hidden="true">
                  <span className="text-xl font-black text-indigo-200">{item.product_name.charAt(0)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <Link href={`/san-pham/${item.product_id}`} className="text-sm font-semibold text-slate-900 hover:text-indigo-600 truncate block">
                    {item.product_name}
                  </Link>
                  <p className="text-xs text-slate-500">× {item.quantity} · {formatVND(item.unit_price)} / cái</p>
                </div>
                <p className="text-sm font-black text-slate-900 shrink-0">
                  {formatVND(String(parseVndInteger(item.unit_price) * item.quantity))}
                </p>
              </div>
            ))}
          </div>
          <div className="px-5 py-4 border-t border-slate-100 bg-slate-50 flex justify-between font-black text-slate-900">
            <span>Tổng cộng</span>
            <span className="text-indigo-700">{formatVND(String(total))}</span>
          </div>
        </section>

        {/* Shipping & payment */}
        <section className="mb-5 rounded-2xl border border-slate-100 bg-white p-5" aria-labelledby="shipping-heading">
          <h2 id="shipping-heading" className="font-bold text-slate-900 mb-4 text-sm">Thông tin giao hàng</h2>
          <div className="space-y-2 text-sm">
            <div className="flex gap-2"><span className="text-slate-500 w-32 shrink-0">Người nhận:</span><span className="font-medium text-slate-900">{order.shipping.recipient_name}</span></div>
            <div className="flex gap-2"><span className="text-slate-500 w-32 shrink-0">Điện thoại:</span><span className="font-medium text-slate-900">{order.shipping.recipient_phone}</span></div>
            <div className="flex gap-2"><span className="text-slate-500 w-32 shrink-0">Địa chỉ:</span><span className="font-medium text-slate-900">{order.shipping.address_text}</span></div>
            <div className="flex gap-2"><span className="text-slate-500 w-32 shrink-0">Thanh toán:</span><span className="font-medium text-slate-900">{paymentMethodLabel(order.payment_method)}</span></div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-wrap gap-3 justify-between items-center">
          <Link href="/don-hang" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-indigo-600 transition">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
            Quay lại danh sách
          </Link>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setReorderOpen(true)}>
              Mua lại đơn này
            </Button>
            {order.status === 'pending' && (
              <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)}>
                Hủy đơn hàng
              </Button>
            )}
          </div>
        </div>

        {/* Confirm cancel dialog */}
        <Dialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          title="Xác nhận hủy đơn hàng"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(false)}>Không, giữ lại</Button>
              <Button variant="danger" size="sm" loading={cancelling} onClick={() => void handleCancel()}>Xác nhận hủy</Button>
            </>
          }
        >
          <p className="text-sm text-slate-700">
            Bạn có chắc muốn hủy đơn hàng <strong>#{order.id.slice(-8).toUpperCase()}</strong> không? Hành động này không thể hoàn tác.
          </p>
        </Dialog>

        {/* Reorder review dialog (checks stock & current price before adding to cart) */}
        <Dialog
          open={reorderOpen}
          onClose={() => setReorderOpen(false)}
          title="Kiểm tra tồn kho & giá hiện tại trước khi mua lại"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setReorderOpen(false)}>Đóng</Button>
              <Button
                size="sm"
                disabled={validReorderRows.length === 0}
                onClick={handleConfirmReorder}
              >
                {validReorderRows.length > 0
                  ? `Thêm ${validReorderRows.length} món vào giỏ`
                  : 'Không có món hợp lệ'}
              </Button>
            </>
          }
        >
          <div className="space-y-2.5 text-xs">
            <p className="text-slate-500">
              Hệ thống kiểm tra lại tồn kho và đơn giá hiện tại trước khi đưa vào giỏ hàng (không tự tạo đơn ngay).
            </p>
            {reorderRows.map((row) => (
              <div key={row.item.product_id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    {row.item.product_name} × {row.item.quantity}
                  </p>
                  {row.available && row.curPrice !== null ? (
                    <p className="text-indigo-700 font-medium mt-0.5">
                      Giá hiện tại: {formatVND(String(row.curPrice))}
                      {row.priceDelta !== 0
                        ? ` (${row.priceDelta > 0 ? `+${formatVND(String(row.priceDelta))}` : `-${formatVND(String(Math.abs(row.priceDelta)))}`})`
                        : ' · Không đổi'}
                    </p>
                  ) : (
                    <p className="text-rose-600 font-medium mt-0.5">Hết hàng / ngừng bán — sẽ bỏ qua</p>
                  )}
                </div>
                <Badge variant={row.available ? 'success' : 'error'}>
                  {row.available ? 'Còn hàng' : 'Bỏ qua'}
                </Badge>
              </div>
            ))}
          </div>
        </Dialog>
      </main>
      <Footer />
    </div>
  );
}

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <OrderDetailContent />
    </Suspense>
  );
}
