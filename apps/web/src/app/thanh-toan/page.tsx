"use client";

import React, { useMemo, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_SHOPS } from '@/lib/mocks';
import { formatVND, generateUUID, paymentMethodLabel } from '@/lib/utils';
import {
  parseVndInteger,
  resolveWebCheckoutSelection,
} from '@/lib/commerce-store';
import { Button, EmptyState } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import type { PaymentMethod } from '@/lib/types';

type CheckoutStep = 'review' | 'quote' | 'processing' | 'success';

function maskKey(key: string): string {
  if (!key) return 'khởi tạo khi xác nhận';
  if (key.length <= 12) return `${key.slice(0, 4)}…`;
  return `${key.slice(0, 8)}…${key.slice(-4)}`;
}

function CheckoutContent() {
  const searchParams = useSearchParams();
  const { error: showError, success: showSuccess } = useToast();
  const {
    hydrated,
    cartItems,
    selectedCartItemIds,
    addresses,
    addAddress,
    placeSelectedCheckout,
  } = useWebCommerce();

  const itemsParam = searchParams.get('items') ?? '';
  const requestedItemIds = useMemo(() => {
    if (itemsParam.trim().length > 0) {
      return itemsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return selectedCartItemIds;
  }, [itemsParam, selectedCartItemIds]);

  const selection = useMemo(
    () => resolveWebCheckoutSelection(cartItems, requestedItemIds),
    [cartItems, requestedItemIds]
  );

  const [step, setStep] = useState<CheckoutStep>('review');
  const [addressId, setAddressId] = useState(addresses[0]?.id ?? '');
  const effectiveAddressId = addresses.some((a) => a.id === addressId)
    ? addressId
    : (addresses[0]?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('demo_cod');
  const [quote, setQuote] = useState<{
    total: string;
    expiresAt: string;
    digest: string;
  } | null>(null);
  const [orderId, setOrderId] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddressText, setNewAddressText] = useState('');

  const payloadDigest = useMemo(() => {
    const ids = selection.validItems
      .map((i) => `${i.id}:${i.quantity}:${i.product?.price_amount ?? '0'}`)
      .sort()
      .join('|');
    return `${selection.shopId ?? ''}|${effectiveAddressId}|${paymentMethod}|${ids}`;
  }, [selection, effectiveAddressId, paymentMethod]);

  const quoteValid = quote !== null && quote.digest === payloadDigest;

  const shop = MOCK_SHOPS.find((s) => s.id === selection.shopId);

  function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    if (newName.trim().length < 2 || newPhone.trim().length < 9 || newAddressText.trim().length < 6) {
      showError('Vui lòng nhập đầy đủ họ tên, SĐT (≥ 9 số) và địa chỉ chi tiết.');
      return;
    }
    const created = addAddress({
      recipient_name: newName.trim(),
      recipient_phone: newPhone.trim(),
      address_text: newAddressText.trim(),
    });
    setAddressId(created.id);
    setShowAddAddress(false);
    setNewName('');
    setNewPhone('');
    setNewAddressText('');
    setQuote(null);
    setStep('review');
    showSuccess('Đã lưu địa chỉ nhận hàng mới.');
  }

  function handleGetQuote() {
    if (!selection.ok) {
      showError(selection.errorMessage ?? 'Vui lòng chọn sản phẩm hợp lệ.');
      return;
    }
    if (!effectiveAddressId) {
      showError('Vui lòng chọn địa chỉ giao hàng.');
      return;
    }
    setQuote({
      total: selection.totalAmountString,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      digest: payloadDigest,
    });
    setStep('quote');
    showSuccess('Đã chốt báo giá (hiệu lực 5 phút).');
  }

  async function handleConfirmCheckout() {
    const expired = quote ? Date.parse(quote.expiresAt) <= Date.now() : true;
    if (!selection.ok || !quoteValid || expired) {
      showError('Báo giá chưa hợp lệ hoặc đã hết hạn/thay đổi — vui lòng lấy báo giá lại.');
      setQuote(null);
      setStep('review');
      return;
    }
    const key = idempotencyKey || generateUUID();
    if (!idempotencyKey) setIdempotencyKey(key);

    setStep('processing');
    await new Promise((r) => setTimeout(r, 350));

    const res = placeSelectedCheckout({
      selectedCartItemIds: selection.validItems.map((i) => i.id),
      addressId: effectiveAddressId,
      paymentMethod,
      idempotencyKey: key,
    });

    if (!res.ok || !res.orderId) {
      showError(res.error ?? 'Không thể xác nhận đơn hàng.');
      setStep('review');
      return;
    }

    setOrderId(res.orderId);
    setStep('success');
    showSuccess('Đặt hàng Demo thành công! Chỉ các sản phẩm đã chọn được xóa khỏi giỏ.');
  }

  if (step === 'success') {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="text-center max-w-md bg-white border border-slate-100 rounded-3xl p-8 shadow-sm">
            <div className="mx-auto mb-5 w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
              <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
            </div>
            <h1 className="text-2xl font-black text-slate-900">Đặt hàng thành công!</h1>
            <p className="mt-3 text-sm text-slate-600">
              Đơn hàng Demo đã được lưu vào danh sách đơn của bạn. Các sản phẩm khác trong giỏ hàng (kể cả cùng shop) vẫn được giữ nguyên.
            </p>
            <p className="mt-2 text-xs text-slate-400 italic">Demo — Mã đơn: {orderId}</p>
            <div className="mt-8 flex flex-col gap-3">
              <Link
                href={`/don-hang/${orderId}`}
                className="rounded-xl bg-indigo-600 px-6 py-3 font-bold text-white hover:bg-indigo-700 transition text-sm"
              >
                Xem chi tiết đơn hàng
              </Link>
              <Link
                href="/gio-hang"
                className="rounded-xl bg-indigo-50 px-6 py-3 font-semibold text-indigo-700 hover:bg-indigo-100 transition text-sm"
              >
                Kiểm tra lại giỏ hàng
              </Link>
              <Link
                href="/"
                className="rounded-xl bg-slate-100 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-200 transition text-sm"
              >
                Tiếp tục mua sắm
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!hydrated) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 mx-auto max-w-4xl w-full px-4 py-12 lg:px-8">
          <div className="h-40 rounded-2xl bg-slate-100 animate-pulse" />
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-4xl w-full px-4 py-6 lg:px-8">
        <h1 className="text-2xl font-black text-slate-900 mb-4">Thanh toán</h1>

        <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-amber-800">
            Chế độ Demo — Không phát sinh giao dịch thật · Phiên bảo vệ:{' '}
            <code className="font-mono">{maskKey(idempotencyKey)}</code>
          </p>
          {shop && (
            <span className="text-xs font-bold text-indigo-700 bg-white border border-indigo-200 px-2.5 py-0.5 rounded-full">
              1 Seller: {shop.name}
            </span>
          )}
        </div>

        {!selection.ok ? (
          <div className="bg-white rounded-2xl border border-slate-100 py-8">
            <EmptyState
              icon={<svg className="w-14 h-14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.3}><path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
              title="Chưa có sản phẩm hợp lệ để thanh toán"
              description={selection.errorMessage ?? 'Vui lòng quay lại Giỏ hàng và tick chọn sản phẩm muốn mua.'}
              action={
                <Link
                  href="/gio-hang"
                  className="inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
                >
                  Về Giỏ hàng chọn món
                </Link>
              }
            />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <div className="space-y-5">
              {/* Selected items */}
              <section className="rounded-2xl border border-slate-100 bg-white overflow-hidden" aria-labelledby="items-section">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50">
                  <h2 id="items-section" className="font-bold text-slate-900 text-sm">
                    1. Sản phẩm thanh toán ({selection.validItems.length} dòng · {shop?.name ?? selection.shopId})
                  </h2>
                  <Link href="/gio-hang" className="text-xs font-semibold text-indigo-600 hover:underline">
                    Đổi lựa chọn
                  </Link>
                </div>
                <div className="divide-y divide-slate-100">
                  {selection.validItems.map((item) => (
                    <div key={item.id} className="flex items-center gap-4 px-5 py-3.5">
                      <div className="w-11 h-11 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0" aria-hidden="true">
                        <span className="text-lg font-black text-indigo-300">
                          {item.product?.name.charAt(0)}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {item.product?.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatVND(item.product!.price_amount)} × {item.quantity}
                        </p>
                      </div>
                      <p className="text-sm font-bold text-slate-900 shrink-0">
                        {formatVND(
                          String(parseVndInteger(item.product!.price_amount) * item.quantity)
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Address */}
              <section className="rounded-2xl border border-slate-100 bg-white p-5" aria-labelledby="address-section">
                <div className="flex items-center justify-between mb-4">
                  <h2 id="address-section" className="font-bold text-slate-900 text-sm">
                    2. Địa chỉ giao hàng
                  </h2>
                  <button
                    type="button"
                    disabled={step === 'processing'}
                    onClick={() => setShowAddAddress((v) => !v)}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    {showAddAddress ? 'Đóng' : '+ Thêm địa chỉ mới'}
                  </button>
                </div>

                {showAddAddress && (
                  <form onSubmit={handleSaveAddress} className="mb-4 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <input
                      type="text"
                      placeholder="Họ tên người nhận"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                    <input
                      type="tel"
                      placeholder="Số điện thoại (≥ 9 số)"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                    <input
                      type="text"
                      placeholder="Địa chỉ nhận hàng chi tiết"
                      value={newAddressText}
                      onChange={(e) => setNewAddressText(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                    <Button type="submit" size="sm">
                      Lưu địa chỉ
                    </Button>
                  </form>
                )}

                <div className="space-y-2">
                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                        effectiveAddressId === addr.id
                          ? 'border-indigo-400 bg-indigo-50'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="address"
                        value={addr.id}
                        disabled={step === 'processing'}
                        checked={effectiveAddressId === addr.id}
                        onChange={() => {
                          setAddressId(addr.id);
                          setQuote(null);
                          setStep('review');
                        }}
                        className="accent-indigo-600 mt-0.5"
                        aria-label={addr.address_text}
                      />
                      <div className="text-sm">
                        <p className="font-semibold text-slate-900">
                          {addr.recipient_name} · {addr.recipient_phone}
                        </p>
                        <p className="text-slate-500 text-xs mt-0.5">{addr.address_text}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </section>

              {/* Payment */}
              <section className="rounded-2xl border border-slate-100 bg-white p-5" aria-labelledby="payment-section">
                <h2 id="payment-section" className="font-bold text-slate-900 mb-4 text-sm">
                  3. Phương thức thanh toán (Demo)
                </h2>
                {(['demo_cod', 'demo_paid'] as PaymentMethod[]).map((method) => (
                  <label
                    key={method}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer mb-2 last:mb-0 transition ${
                      paymentMethod === method
                        ? 'border-indigo-400 bg-indigo-50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment"
                      value={method}
                      disabled={step === 'processing'}
                      checked={paymentMethod === method}
                      onChange={() => {
                        setPaymentMethod(method);
                        setQuote(null);
                        setStep('review');
                      }}
                      className="accent-indigo-600"
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {paymentMethodLabel(method)}
                      </p>
                      <p className="text-xs text-amber-600 mt-0.5">
                        Chỉ dành cho demo — không phải giao dịch thực
                      </p>
                    </div>
                  </label>
                ))}
              </section>
            </div>

            {/* Summary & Quote -> Confirm */}
            <div>
              <div className="sticky top-24 rounded-2xl border border-slate-100 bg-white p-5 space-y-4">
                <h2 className="font-bold text-slate-900">Tóm tắt đơn</h2>
                <div className="space-y-1.5 text-xs text-slate-600">
                  {selection.validItems.map((i) => (
                    <div key={i.id} className="flex justify-between gap-2">
                      <span className="truncate">
                        {i.product?.name} × {i.quantity}
                      </span>
                      <span className="font-medium shrink-0">
                        {formatVND(
                          String(parseVndInteger(i.product!.price_amount) * i.quantity)
                        )}
                      </span>
                    </div>
                  ))}
                  <div className="border-t border-slate-100 pt-2 mt-2 flex justify-between font-black text-slate-900 text-sm">
                    <span>Tổng thanh toán</span>
                    <span className="text-indigo-700">{formatVND(selection.totalAmountString)}</span>
                  </div>
                </div>

                {step !== 'processing' && !quoteValid && (
                  <Button fullWidth onClick={handleGetQuote} disabled={!effectiveAddressId}>
                    Lấy báo giá (Quote)
                  </Button>
                )}

                {step !== 'processing' && quoteValid && quote && (
                  <>
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                      <p className="font-bold mb-1">✓ Báo giá đã chốt</p>
                      <p>
                        Tổng chốt: <strong>{formatVND(quote.total)}</strong>
                      </p>
                      <p className="mt-0.5 text-emerald-700">
                        Hiệu lực: 5 phút (Demo) · Đổi thông tin sẽ hủy báo giá
                      </p>
                    </div>
                    <Button fullWidth onClick={() => void handleConfirmCheckout()}>
                      Xác nhận đặt hàng
                    </Button>
                    <Button
                      fullWidth
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setQuote(null);
                        setStep('review');
                      }}
                    >
                      Chỉnh sửa lại
                    </Button>
                  </>
                )}

                {step === 'processing' && (
                  <div className="flex flex-col items-center gap-3 py-4">
                    <div
                      className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"
                      role="status"
                      aria-label="Đang xử lý..."
                    />
                    <p className="text-sm text-slate-600 font-medium">Đang xử lý đơn hàng…</p>
                    <p className="text-xs text-slate-400">Vui lòng không đóng trang này</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <CheckoutContent />
    </Suspense>
  );
}
