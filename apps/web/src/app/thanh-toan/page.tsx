"use client";

import React, { Suspense, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { requestBusiness } from '@/lib/api/commerce';
import { webApi } from '@/lib/api/client';
import { formatVND, generateUUID, paymentMethodLabel } from '@/lib/utils';
import { Button } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import type { Address, Cart, CheckoutQuote, CheckoutRequest, CheckoutResult, Page, PaymentMethod } from '@/lib/types';

type CheckoutStep = 'select' | 'quote' | 'processing' | 'success' | 'error';

export default function CheckoutPage() {
  const { profile } = useAuth();
  return <Suspense fallback={<p>Đang tải thanh toán…</p>}><CheckoutContent key={profile?.id ?? 'guest'} ownerId={profile?.id} /></Suspense>;
}

function CheckoutContent({ ownerId }: { ownerId?: string }) {
  const preferredShop = useSearchParams().get('shop');
  const storageKey = ownerId ? 'smartshop.checkout.' + ownerId : null;
  const mutationLock = useRef(false);
  const { error: showError } = useToast();
  const [restored] = useState(() => {
    if (!storageKey || typeof window === 'undefined') return null;
    try {
      const prior = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') as { key?: string; body?: CheckoutRequest } | null;
      if (prior?.key && prior.body?.quote_token && Array.isArray(prior.body.cart_item_ids)) return prior;
    } catch { /* No usable saved request. */ }
    return null;
  });
  const [step, setStep] = useState<CheckoutStep>(restored ? 'processing' : 'select');
  const [selection, setSelectedItems] = useState<string[]>();
  const [addressId, setAddressId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('demo_cod');
  const [quote, setQuote] = useState<{ total: string; expiresAt: string; token: string } | null>(null);
  const [orderId, setOrderId] = useState('');
  const [errorMsg, setErrorMsg] = useState(restored ? 'Có yêu cầu đặt hàng chưa xác nhận. Kiểm tra lại với cùng mã.' : '');
  const [idempotencyKey, setIdempotencyKey] = useState(restored?.key ?? '');

  const cartResult = useBusinessQuery<Cart>('/cart');
  const addressResult = useBusinessQuery<Page<Address>>('/addresses');

  const addresses = addressResult.data?.items ?? [];
  const chosenAddress = addressId || addresses[0]?.id || '';
  const [quotedBody, setQuotedBody] = useState<CheckoutRequest | undefined>(restored?.body);
  const [quoting, setQuoting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const availableItems = (cartResult.data?.items ?? []).filter(i => i.availability === 'available' && i.product);

  const groups = Object.entries(availableItems.reduce<Record<string, typeof availableItems>>((acc, item) => { (acc[item.shop_id] ??= []).push(item); return acc; }, {}));

  const selectedItems = selection ?? availableItems.filter(i => i.shop_id === preferredShop).map(i => i.id);
  const selectedCartItems = availableItems.filter(i => selectedItems.includes(i.id));
  const sellerCount = new Set(selectedCartItems.map(i => i.shop_id)).size;
  const total = selectedCartItems.reduce((sum, i) => sum + Number(i.product!.price_amount) * Number(i.quantity), 0);

  const toggleItem = (id: string) => { if (step === 'select' && !quoting) setSelectedItems(selectedItems.includes(id) ? selectedItems.filter(x => x !== id) : [...selectedItems, id]); };

  async function getQuote() {
    if (quoting || !chosenAddress || sellerCount !== 1) return;
    const input = { cart_item_ids: selectedCartItems.map(i => i.id), address_id: chosenAddress, payment_method: paymentMethod };
    setQuoting(true);
    try {
      const result = await requestBusiness<CheckoutQuote>('/checkout/quote', { method: 'POST', body: input });
      setQuote({ total: result.total_amount, expiresAt: result.expires_at, token: result.quote_token });
      setQuotedBody({ ...input, quote_token: result.quote_token });
      setIdempotencyKey(generateUUID());
      setStep('quote');
    } catch (cause) {
      showError(cause instanceof Error ? cause.message : 'Không thể tạo báo giá.');
    } finally { setQuoting(false); }
  }

  async function confirmCheckout() {
    if (!quotedBody || !idempotencyKey || mutationLock.current || !storageKey) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ body: quotedBody, key: idempotencyKey }));
    } catch {
      showError('Không thể lưu yêu cầu chống tạo đơn trùng trên trình duyệt.');
      return;
    }
    mutationLock.current = true;
    setConfirming(true);
    setStep('processing');
    try {
      const result = await webApi.request<CheckoutResult>('/checkout', { method: 'POST', body: quotedBody, idempotencyKey });
      if (!result.ok) {
        setErrorMsg(result.error.message);
        const uncertain = result.status === 0 || result.status >= 500 || result.error.code === 'CHECKOUT_OUTCOME_UNKNOWN';
        if (!uncertain) sessionStorage.removeItem(storageKey);
        setStep(uncertain ? 'processing' : 'error');
        return;
      }
      if (result.data.state === 'succeeded' && result.data.order_id) {
        sessionStorage.removeItem(storageKey);
        setOrderId(result.data.order_id);
        setStep('success');
      } else {
        setErrorMsg('Đang xác nhận đơn hàng, hãy kiểm tra lại cùng yêu cầu.');
      }
    } finally { mutationLock.current = false; setConfirming(false); }
  }

  if (step !== 'processing' && (cartResult.loading || addressResult.loading || cartResult.error || addressResult.error)) {
    return <main className="p-8" role="status">{cartResult.error ?? addressResult.error ?? 'Đang tải giỏ hàng và địa chỉ…'}</main>;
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
            <p className="mt-3 text-sm text-slate-600">Đơn hàng đã được tạo.</p>
            <p className="mt-2 text-xs text-slate-400 italic">Mã đơn: {orderId}</p>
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

                return (
                  <div key={shopId}>
                    <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-600">{shopId}</p>
                    </div>
                    {items.map(item => (
                      <label key={item.id} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-0">
                        <input type="checkbox" checked={selectedItems.includes(item.id)} onChange={() => toggleItem(item.id)} className="accent-indigo-600 w-4 h-4" aria-label={item.product?.name} />
                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-indigo-50 flex items-center justify-center shrink-0">
                          <ProductThumbnail
                            name={item.product?.name ?? item.product_id}
                            thumbnailUrl={item.product?.thumbnail_url ?? null}
                            initialClassName="text-lg font-black text-indigo-200"
                          />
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
                {addresses.map(addr => (
                  <label key={addr.id} className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${chosenAddress === addr.id ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:border-slate-300'}`}>
                    <input type="radio" name="address" value={addr.id} checked={chosenAddress === addr.id} onChange={() => setAddressId(addr.id)} className="accent-indigo-600 mt-0.5" aria-label={addr.address_text} />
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

              {step === 'error' && <div role="alert"><p>{errorMsg}</p><Button onClick={() => setStep('select')}>Tạo báo giá mới</Button></div>}
              {step === 'select' && (
                <Button fullWidth onClick={getQuote} disabled={selectedCartItems.length === 0 || sellerCount > 1 || !chosenAddress || quoting}>
                  Xem báo giá
                </Button>
              )}

              {step === 'quote' && quote && (
                <>
                  <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 text-xs text-indigo-800">
                    <p className="font-bold mb-1">Báo giá đã xác nhận</p>
                    <p>Tổng: <strong>{formatVND(quote.total)}</strong></p>
                    <p className="mt-0.5 text-indigo-600">Hết hạn: {new Date(quote.expiresAt).toLocaleTimeString()}</p>
                  </div>
                  <Button fullWidth onClick={confirmCheckout} disabled={confirming}>Xác nhận đặt hàng</Button>
                  <Button fullWidth variant="ghost" size="sm" onClick={() => setStep('select')}>Quay lại</Button>
                </>
              )}

              {step === 'processing' && (
                <div role="status" className="space-y-2">
                  <p>{confirming ? 'Đang xác nhận…' : errorMsg}</p>
                  {!confirming && <Button fullWidth onClick={confirmCheckout}>Kiểm tra lại đơn</Button>}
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
