"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_CART, MOCK_ADDRESSES, MOCK_SHOPS } from '@/lib/mocks';
import { formatVND, generateUUID, paymentMethodLabel } from '@/lib/utils';
import { Button, Dialog, Input, Select } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import type { PaymentMethod } from '@/lib/types';

type CheckoutStep = 'select' | 'quote' | 'processing' | 'success' | 'error';

function createMockQuoteData(totalAmount: number) {
  const now = Date.now();
  return {
    total: totalAmount.toString(),
    expiresAt: new Date(now + 5 * 60 * 1000).toISOString(),
    token: 'mock-quote-' + now,
  };
}

export default function CheckoutPage() {
  const router = useRouter();
  const { error: showError } = useToast();
  const [step, setStep] = useState<CheckoutStep>('select');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [addressId, setAddressId] = useState(MOCK_ADDRESSES[0]?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('demo_cod');
  const [quote, setQuote] = useState<{ total: string; expiresAt: string; token: string } | null>(null);
  const [orderId, setOrderId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');

  const availableItems = MOCK_CART.items.filter(i => i.availability === 'available' && i.product);
  const groups = Object.entries(availableItems.reduce<Record<string, typeof availableItems>>((acc, item) => { (acc[item.shop_id] ??= []).push(item); return acc; }, {}));

  const selectedCartItems = availableItems.filter(i => selectedItems.includes(i.id));
  const sellerCount = new Set(selectedCartItems.map(i => i.shop_id)).size;
  const total = selectedCartItems.reduce((sum, i) => sum + Number(i.product!.price_amount) * Number(i.quantity), 0);

  const toggleItem = (id: string) => setSelectedItems(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  async function getQuote() {
    if (sellerCount > 1) { showError('Chỉ được chọn sản phẩm từ một cửa hàng.'); return; }
    if (!addressId) { showError('Vui lòng chọn địa chỉ giao hàng.'); return; }
    if (selectedItems.length === 0) { showError('Vui lòng chọn ít nhất một sản phẩm.'); return; }
    if (!idempotencyKey) setIdempotencyKey(generateUUID());
    setStep('quote');
    await new Promise(r => setTimeout(r, 600));
    setQuote(createMockQuoteData(total));
  }

  async function confirmCheckout() {
    const key = idempotencyKey || generateUUID();
    if (!idempotencyKey) setIdempotencyKey(key);
    setStep('processing');
    await new Promise(r => setTimeout(r, 1200));
    setOrderId('order-' + key.slice(0, 8));
    setStep('success');
  }

  if (step === 'success') {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="text-center max-w-sm">
            <div className="mx-auto mb-5 w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
              <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
            </div>
            <h1 className="text-2xl font-black text-slate-900">Đặt hàng thành công!</h1>
            <p className="mt-3 text-sm text-slate-600">Đơn hàng của bạn đã được xác nhận. Chúng tôi sẽ liên hệ sớm nhất có thể.</p>
            <p className="mt-2 text-xs text-slate-400 italic">Demo — Mã đơn: {orderId}</p>
            <div className="mt-8 flex flex-col gap-3">
              <Link href={`/don-hang/${orderId}`} className="rounded-xl bg-indigo-600 px-6 py-3 font-bold text-white hover:bg-indigo-700 transition text-sm">Xem đơn hàng</Link>
              <Link href="/" className="rounded-xl bg-slate-100 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-200 transition text-sm">Tiếp tục mua sắm</Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-4xl w-full px-4 py-6 lg:px-8">
        <h1 className="text-2xl font-black text-slate-900 mb-6">Thanh toán</h1>

        <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
          <p className="text-xs font-semibold text-amber-700">🔧 Demo — Thanh toán không thực · Khóa idempotency: <code className="font-mono">{idempotencyKey.slice(0, 16)}…</code></p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5">
            {/* Select items */}
            <section className="rounded-2xl border border-slate-100 bg-white overflow-hidden" aria-labelledby="items-section">
              <h2 id="items-section" className="px-5 py-3.5 border-b border-slate-100 font-bold text-slate-900 text-sm">Chọn sản phẩm thanh toán</h2>
              {sellerCount > 1 && (
                <div className="mx-5 mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 font-medium">
                  Bạn đã chọn sản phẩm từ {sellerCount} cửa hàng. Mỗi lần thanh toán chỉ được chọn một cửa hàng.
                </div>
              )}
              {groups.map(([shopId, items]) => {
                const shop = MOCK_SHOPS.find(s => s.id === shopId);
                return (
                  <div key={shopId}>
                    <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-600">{shop?.name}</p>
                    </div>
                    {items.map(item => (
                      <label key={item.id} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-0">
                        <input type="checkbox" checked={selectedItems.includes(item.id)} onChange={() => toggleItem(item.id)} className="accent-indigo-600 w-4 h-4" aria-label={item.product?.name} />
                        <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center shrink-0" aria-hidden="true">
                          <span className="text-lg font-black text-indigo-200">{item.product?.name.charAt(0)}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{item.product?.name}</p>
                          <p className="text-xs text-slate-500">× {item.quantity}</p>
                        </div>
                        <p className="text-sm font-bold text-slate-900 shrink-0">{item.product && formatVND((Number(item.product.price_amount) * Number(item.quantity)).toString())}</p>
                      </label>
                    ))}
                  </div>
                );
              })}
            </section>

            {/* Address */}
            <section className="rounded-2xl border border-slate-100 bg-white p-5" aria-labelledby="address-section">
              <h2 id="address-section" className="font-bold text-slate-900 mb-4 text-sm">Địa chỉ giao hàng</h2>
              <div className="space-y-2">
                {MOCK_ADDRESSES.map(addr => (
                  <label key={addr.id} className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${addressId === addr.id ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:border-slate-300'}`}>
                    <input type="radio" name="address" value={addr.id} checked={addressId === addr.id} onChange={() => setAddressId(addr.id)} className="accent-indigo-600 mt-0.5" aria-label={addr.address_text} />
                    <div className="text-sm">
                      <p className="font-semibold text-slate-900">{addr.recipient_name} · {addr.recipient_phone}</p>
                      <p className="text-slate-500 text-xs mt-0.5">{addr.address_text}</p>
                    </div>
                  </label>
                ))}
                <Link href="/dia-chi" className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 mt-2 pl-1 transition">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                  Thêm địa chỉ mới
                </Link>
              </div>
            </section>

            {/* Payment */}
            <section className="rounded-2xl border border-slate-100 bg-white p-5" aria-labelledby="payment-section">
              <h2 id="payment-section" className="font-bold text-slate-900 mb-4 text-sm">Phương thức thanh toán</h2>
              {(['demo_cod', 'demo_paid'] as PaymentMethod[]).map(method => (
                <label key={method} className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer mb-2 last:mb-0 transition ${paymentMethod === method ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:border-slate-300'}`}>
                  <input type="radio" name="payment" value={method} checked={paymentMethod === method} onChange={() => setPaymentMethod(method)} className="accent-indigo-600" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{paymentMethodLabel(method)}</p>
                    <p className="text-xs text-amber-600 mt-0.5">Chỉ dành cho demo — không phải giao dịch thực</p>
                  </div>
                </label>
              ))}
            </section>
          </div>

          {/* Summary */}
          <div>
            <div className="sticky top-24 rounded-2xl border border-slate-100 bg-white p-5 space-y-4">
              <h2 className="font-bold text-slate-900">Tóm tắt</h2>
              {selectedCartItems.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa chọn sản phẩm nào.</p>
              ) : (
                <div className="space-y-1.5 text-xs text-slate-600">
                  {selectedCartItems.map(i => (
                    <div key={i.id} className="flex justify-between">
                      <span className="truncate max-w-36">{i.product?.name} × {i.quantity}</span>
                      <span className="font-medium shrink-0 ml-2">{formatVND((Number(i.product!.price_amount) * Number(i.quantity)).toString())}</span>
                    </div>
                  ))}
                  <div className="border-t border-slate-100 pt-2 mt-2 flex justify-between font-black text-slate-900 text-sm">
                    <span>Tổng</span>
                    <span className="text-indigo-700">{formatVND(total.toString())}</span>
                  </div>
                </div>
              )}

              {step === 'select' && (
                <Button fullWidth onClick={getQuote} disabled={selectedCartItems.length === 0 || sellerCount > 1 || !addressId}>
                  Xem báo giá
                </Button>
              )}

              {step === 'quote' && quote && (
                <>
                  <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 text-xs text-indigo-800">
                    <p className="font-bold mb-1">Báo giá đã xác nhận</p>
                    <p>Tổng: <strong>{formatVND(quote.total)}</strong></p>
                    <p className="mt-0.5 text-indigo-600">Hiệu lực: 5 phút (Demo)</p>
                  </div>
                  <Button fullWidth onClick={confirmCheckout}>Xác nhận đặt hàng</Button>
                  <Button fullWidth variant="ghost" size="sm" onClick={() => setStep('select')}>Quay lại</Button>
                </>
              )}

              {step === 'processing' && (
                <div className="flex flex-col items-center gap-3 py-4">
                  <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" role="status" aria-label="Đang xử lý..." />
                  <p className="text-sm text-slate-600 font-medium">Đang xử lý đơn hàng…</p>
                  <p className="text-xs text-slate-400">Vui lòng không đóng trang này</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
