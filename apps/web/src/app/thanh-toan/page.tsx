"use client";

import React, { Suspense, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { notifyCartChanged, requestBusiness } from '@/lib/api/commerce';
import { webApi } from '@/lib/api/client';
import { formatShopFallbackName, useShopDirectory } from '@/lib/api/shop-directory';
import { resolveInitialCheckoutSelection } from '@/lib/catalog-helpers';
import { formatVND, generateUUID } from '@/lib/utils';
import { Button } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { PageShellFallback } from '@/components/ui/PageState';
import type { Address, Cart, CheckoutQuote, CheckoutRequest, CheckoutResult, Page, PaymentMethod } from '@/lib/types';

type CheckoutStep = 'select' | 'quote' | 'processing' | 'success' | 'error';

const PAYMENT_OPTIONS: Array<{ value: PaymentMethod; title: string; subtitle: string }> = [
  {
    value: 'demo_cod',
    title: 'Thanh toán khi nhận hàng (COD — mô phỏng)',
    subtitle: 'Xác nhận đơn COD trong môi trường thử nghiệm, không phát sinh thu tiền thật.',
  },
  {
    value: 'demo_paid',
    title: 'Đánh dấu đã thanh toán (mô phỏng thử nghiệm)',
    subtitle: 'Không kết nối cổng ngân hàng thật — chỉ dùng kiểm thử luồng trạng thái đơn.',
  },
];

export default function CheckoutPage() {
  const { profile } = useAuth();
  return (
    <Suspense fallback={<PageShellFallback loading={true} loadingText="Đang tải thanh toán…" />}>
      <CheckoutContent key={profile?.id ?? 'guest'} ownerId={profile?.id} />
    </Suspense>
  );
}

function CheckoutContent({ ownerId }: { ownerId?: string }) {
  const searchParams = useSearchParams();
  const preferredShop = searchParams.get('shop');
  const preferredProduct = searchParams.get('product');
  const preferredItemsParam = searchParams.get('items');
  const preferredCartItemIds = useMemo(
    () => (preferredItemsParam ? preferredItemsParam.split(',').map((s) => s.trim()).filter(Boolean) : null),
    [preferredItemsParam]
  );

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
  const [errorMsg, setErrorMsg] = useState(restored ? 'Có yêu cầu đặt hàng đang chờ xác nhận. Vui lòng kiểm tra lại kết quả.' : '');
  const [idempotencyKey, setIdempotencyKey] = useState(restored?.key ?? '');

  const cartResult = useBusinessQuery<Cart>('/cart');
  const addressResult = useBusinessQuery<Page<Address>>('/addresses');

  const addresses = addressResult.data?.items ?? [];
  const chosenAddress = addressId || addresses[0]?.id || '';
  const [quotedBody, setQuotedBody] = useState<CheckoutRequest | undefined>(restored?.body);
  const [quoting, setQuoting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const availableItems = useMemo(
    () => (cartResult.data?.items ?? []).filter(i => i.availability === 'available' && i.product),
    [cartResult.data]
  );

  const groups = useMemo(
    () =>
      Object.entries(
        availableItems.reduce<Record<string, typeof availableItems>>((acc, item) => {
          (acc[item.shop_id] ??= []).push(item);
          return acc;
        }, {})
      ),
    [availableItems]
  );

  const shopIds = useMemo(() => groups.map(([id]) => id), [groups]);
  const shopDirectory = useShopDirectory(shopIds);

  const selectedItems = useMemo(() => {
    if (selection !== undefined) return selection;
    return resolveInitialCheckoutSelection(availableItems, {
      preferredShopId: preferredShop,
      preferredProductId: preferredProduct,
      preferredCartItemIds,
    });
  }, [selection, availableItems, preferredShop, preferredProduct, preferredCartItemIds]);

  const selectedCartItems = availableItems.filter(i => selectedItems.includes(i.id));
  const sellerCount = new Set(selectedCartItems.map(i => i.shop_id)).size;
  const total = selectedCartItems.reduce((sum, i) => sum + Number(i.product!.price_amount) * Number(i.quantity), 0);

  const toggleItem = (id: string) => {
    if (step === 'select' && !quoting) {
      setSelectedItems(
        selectedItems.includes(id)
          ? selectedItems.filter(x => x !== id)
          : [...selectedItems, id]
      );
    }
  };

  async function getQuote() {
    if (quoting || !chosenAddress || sellerCount !== 1 || selectedCartItems.length === 0) return;
    const input = {
      cart_item_ids: selectedCartItems.map(i => i.id),
      address_id: chosenAddress,
      payment_method: paymentMethod,
    };
    setQuoting(true);
    try {
      const result = await requestBusiness<CheckoutQuote>('/checkout/quote', { method: 'POST', body: input });
      setQuote({ total: result.total_amount, expiresAt: result.expires_at, token: result.quote_token });
      setQuotedBody({ ...input, quote_token: result.quote_token });
      setIdempotencyKey(generateUUID());
      setStep('quote');
    } catch (cause) {
      showError(cause instanceof Error ? cause.message : 'Không thể tạo báo giá.');
    } finally {
      setQuoting(false);
    }
  }

  async function confirmCheckout() {
    if (!quotedBody || !idempotencyKey || mutationLock.current || !storageKey) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ body: quotedBody, key: idempotencyKey }));
    } catch {
      showError('Không thể lưu trạng thái chống tạo đơn trùng trên trình duyệt.');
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
        notifyCartChanged();
      } else {
        setErrorMsg('Đơn hàng đang được hệ thống xử lý, vui lòng bấm kiểm tra lại.');
      }
    } finally {
      mutationLock.current = false;
      setConfirming(false);
    }
  }

  if (step !== 'processing' && (cartResult.loading || addressResult.loading || cartResult.error || addressResult.error)) {
    return (
      <PageShellFallback
        loading={cartResult.loading || addressResult.loading}
        error={cartResult.error ?? addressResult.error}
        loadingText="Đang tải giỏ hàng và địa chỉ…"
        onRetry={() => {
          cartResult.retry();
          addressResult.retry();
        }}
      />
    );
  }

  if (step === 'success') {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="text-center max-w-sm">
            <div className="mx-auto mb-5 w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
              <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h1 className="text-2xl font-black text-slate-900">Đặt hàng thành công!</h1>
            <p className="mt-3 text-sm text-slate-600">
              Đơn hàng của bạn đã được ghi nhận. Các sản phẩm chưa chọn vẫn được giữ nguyên trong giỏ hàng.
            </p>
            <p className="mt-2 text-xs text-slate-400">Mã đơn: #{orderId.slice(-8).toUpperCase()}</p>
            <div className="mt-8 flex flex-col gap-3">
              <Link href={`/don-hang/${orderId}`} className="rounded-xl bg-indigo-600 px-6 py-3 font-bold text-white hover:bg-indigo-700 transition text-sm">
                Xem đơn hàng
              </Link>
              <Link href="/gio-hang" className="rounded-xl bg-slate-100 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-200 transition text-sm">
                Quay lại giỏ hàng
              </Link>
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
        <h1 className="text-2xl font-black text-slate-900 mb-4">Xác nhận đặt hàng</h1>

        <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800">
          Môi trường thử nghiệm: đơn hàng được ghi nhận thực tế nhưng bước thanh toán là mô phỏng (không thu tiền thật). Hệ thống tự động chống tạo đơn trùng nếu bạn bấm nhiều lần.
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5">
            <section className="rounded-2xl border border-slate-100 bg-white overflow-hidden" aria-labelledby="items-section">
              <h2 id="items-section" className="px-5 py-3.5 border-b border-slate-100 font-bold text-slate-900 text-sm">
                Chọn sản phẩm thanh toán
              </h2>
              {sellerCount > 1 && (
                <div className="mx-5 mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 font-medium">
                  Bạn đang chọn sản phẩm từ {sellerCount} cửa hàng khác nhau. Mỗi lần đặt hàng chỉ thanh toán trong 1 cửa hàng.
                </div>
              )}
              {groups.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  Không có sản phẩm khả dụng trong giỏ hàng.{' '}
                  <Link href="/san-pham" className="text-indigo-600 font-semibold hover:underline">Mua sắm ngay</Link>
                </div>
              ) : (
                groups.map(([shopId, items]) => {
                  const shopName = formatShopFallbackName(shopId, shopDirectory[shopId]?.name);
                  return (
                    <div key={shopId}>
                      <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100">
                        <p className="text-xs font-bold text-slate-700">{shopName}</p>
                      </div>
                      {items.map(item => (
                        <label key={item.id} className="flex items-center gap-3.5 px-5 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-0">
                          <input
                            type="checkbox"
                            checked={selectedItems.includes(item.id)}
                            disabled={step !== 'select' || quoting}
                            onChange={() => toggleItem(item.id)}
                            className="accent-indigo-600 w-4 h-4 shrink-0"
                            aria-label={item.product?.name}
                          />
                          <ProductThumbnail
                            src={item.product?.thumbnail_url}
                            alt={item.product?.name ?? 'Sản phẩm'}
                            className="w-11 h-11 rounded-lg shrink-0 border border-slate-100"
                            fallbackTextClassName="text-base"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{item.product?.name}</p>
                            <p className="text-xs text-slate-500">× {item.quantity}</p>
                          </div>
                          <p className="text-sm font-bold text-slate-900 shrink-0">
                            {item.product && formatVND((Number(item.product.price_amount) * Number(item.quantity)).toString())}
                          </p>
                        </label>
                      ))}
                    </div>
                  );
                })
              )}
            </section>

            <section className="rounded-2xl border border-slate-100 bg-white p-5" aria-labelledby="address-section">
              <h2 id="address-section" className="font-bold text-slate-900 mb-4 text-sm">Địa chỉ giao hàng</h2>
              <div className="space-y-2">
                {addresses.map(addr => (
                  <label key={addr.id} className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${chosenAddress === addr.id ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:border-slate-300'}`}>
                    <input type="radio" name="address" value={addr.id} checked={chosenAddress === addr.id} disabled={step !== 'select'} onChange={() => setAddressId(addr.id)} className="accent-indigo-600 mt-0.5" aria-label={addr.address_text} />
                    <div className="text-sm">
                      <p className="font-semibold text-slate-900">{addr.recipient_name} · {addr.recipient_phone}</p>
                      <p className="text-slate-500 text-xs mt-0.5">{addr.address_text}</p>
                    </div>
                  </label>
                ))}
                <Link href="/dia-chi" className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 mt-2 pl-1 transition">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  Thêm địa chỉ mới
                </Link>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-100 bg-white p-5" aria-labelledby="payment-section">
              <h2 id="payment-section" className="font-bold text-slate-900 mb-4 text-sm">Phương thức thanh toán</h2>
              {PAYMENT_OPTIONS.map(option => (
                <label key={option.value} className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer mb-2 last:mb-0 transition ${paymentMethod === option.value ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:border-slate-300'}`}>
                  <input type="radio" name="payment" value={option.value} checked={paymentMethod === option.value} disabled={step !== 'select'} onChange={() => setPaymentMethod(option.value)} className="accent-indigo-600 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{option.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{option.subtitle}</p>
                  </div>
                </label>
              ))}
            </section>
          </div>

          <div>
            <div className="sticky top-24 rounded-2xl border border-slate-100 bg-white p-5 space-y-4 shadow-xs">
              <h2 className="font-bold text-slate-900">Tóm tắt thanh toán</h2>
              {selectedCartItems.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa chọn sản phẩm nào.</p>
              ) : (
                <div className="space-y-1.5 text-xs text-slate-600">
                  {selectedCartItems.map(i => (
                    <div key={i.id} className="flex justify-between gap-2">
                      <span className="truncate">{i.product?.name} × {i.quantity}</span>
                      <span className="font-medium shrink-0">{formatVND((Number(i.product!.price_amount) * Number(i.quantity)).toString())}</span>
                    </div>
                  ))}
                  <div className="border-t border-slate-100 pt-2 mt-2 flex justify-between font-black text-slate-900 text-sm">
                    <span>Tổng</span>
                    <span className="text-indigo-700">{formatVND(total.toString())}</span>
                  </div>
                </div>
              )}

              {step === 'error' && (
                <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-2 text-xs text-red-700">
                  <p>{errorMsg}</p>
                  <Button fullWidth size="sm" onClick={() => setStep('select')}>Tạo báo giá mới</Button>
                </div>
              )}
              {step === 'select' && (
                <Button fullWidth onClick={getQuote} loading={quoting} disabled={selectedCartItems.length === 0 || sellerCount !== 1 || !chosenAddress || quoting}>
                  Xem báo giá chính thức
                </Button>
              )}

              {step === 'quote' && quote && (
                <>
                  <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 text-xs text-indigo-800">
                    <p className="font-bold mb-1">Báo giá đã xác nhận từ hệ thống</p>
                    <p>Tổng thanh toán: <strong>{formatVND(quote.total)}</strong></p>
                    <p className="mt-0.5 text-indigo-600">Hiệu lực đến: {new Date(quote.expiresAt).toLocaleTimeString('vi-VN')}</p>
                  </div>
                  <Button fullWidth onClick={confirmCheckout} loading={confirming} disabled={confirming}>
                    Xác nhận đặt hàng
                  </Button>
                  <Button fullWidth variant="ghost" size="sm" onClick={() => setStep('select')} disabled={confirming}>
                    Thay đổi sản phẩm
                  </Button>
                </>
              )}

              {step === 'processing' && (
                <div role="status" className="space-y-2 text-xs text-slate-600">
                  <p>{confirming ? 'Đang xác nhận đơn hàng…' : errorMsg}</p>
                  {!confirming && <Button fullWidth onClick={confirmCheckout}>Kiểm tra lại trạng thái đơn</Button>}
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
