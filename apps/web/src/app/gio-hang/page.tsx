"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { setCartItemQuantity } from '@/lib/api/commerce';
import { formatShopFallbackName, useShopDirectory } from '@/lib/api/shop-directory';
import { formatVND } from '@/lib/utils';
import { EmptyState } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { PageShellFallback } from '@/components/ui/PageState';
import type { Cart, CartItem } from '@/lib/types';

export default function CartPage() {
  const { success, info, error } = useToast();
  const initial = useBusinessQuery<Cart>('/cart');
  const [updated, setCart] = useState<Cart>();
  const [busy, setBusy] = useState(false);
  const cart = updated ?? initial.data ?? { items: [] };
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [selectedItemIds, setSelectedItemIds] = useState<string[] | null>(null);

  const groups = useMemo(
    () =>
      Object.entries(
        cart.items.reduce<Record<string, CartItem[]>>((acc, item) => {
          (acc[item.shop_id] ??= []).push(item);
          return acc;
        }, {})
      ),
    [cart.items]
  );

  const shopIds = useMemo(() => groups.map(([id]) => id), [groups]);
  const shopDirectory = useShopDirectory(shopIds);

  const activeShopId = selectedShopId && groups.some(([id]) => id === selectedShopId)
    ? selectedShopId
    : (groups[0]?.[0] ?? '');

  async function changeQuantity(item: CartItem, quantity: number) {
    if (busy) return;
    setBusy(true);
    try {
      const nextCart = await setCartItemQuantity(item.product_id, quantity);
      setCart(nextCart);
      if (quantity === 0) {
        success('Đã xóa sản phẩm khỏi giỏ hàng.');
        setSelectedItemIds((prev) => (prev ? prev.filter((id) => id !== item.id) : null));
      }
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'Không thể cập nhật giỏ hàng.');
    } finally {
      setBusy(false);
    }
  }

  function selectShop(shopId: string) {
    setSelectedShopId(shopId);
    const availableIds = cart.items
      .filter((i) => i.shop_id === shopId && i.availability === 'available' && i.product)
      .map((i) => i.id);
    setSelectedItemIds(availableIds);
  }

  function toggleCartItem(item: CartItem) {
    if (item.availability !== 'available' || !item.product) return;
    if (activeShopId !== item.shop_id) {
      setSelectedShopId(item.shop_id);
      setSelectedItemIds([item.id]);
      return;
    }
    const base = effectiveSelectedIds;
    const next = base.includes(item.id)
      ? base.filter((id) => id !== item.id)
      : [...base, item.id];
    setSelectedItemIds(next);
  }

  const effectiveSelectedIds = (() => {
    if (!activeShopId) return [];
    const shopAvailable = cart.items
      .filter((i) => i.shop_id === activeShopId && i.availability === 'available' && i.product)
      .map((i) => i.id);
    if (selectedItemIds === null) return shopAvailable;
    const valid = new Set(shopAvailable);
    return selectedItemIds.filter((id) => valid.has(id));
  })();

  const selectedItems = cart.items.filter((i) => effectiveSelectedIds.includes(i.id) && i.product);
  const selectedTotal = selectedItems.reduce(
    (sum, i) => sum + Number(i.product!.price_amount) * Number(i.quantity),
    0
  );

  const availabilityLabel: Record<string, string> = {
    available: 'Còn hàng',
    out_of_stock: 'Hết hàng',
    unavailable: 'Không khả dụng',
  };

  if (initial.loading || initial.error) {
    return (
      <PageShellFallback
        loading={initial.loading}
        error={initial.error}
        loadingText="Đang tải giỏ hàng…"
        onRetry={initial.retry}
      />
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <EmptyState
            icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
            title="Giỏ hàng trống"
            description="Bạn chưa có sản phẩm nào trong giỏ hàng. Hãy khám phá sản phẩm ngay!"
            action={<Link href="/san-pham" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition">Mua sắm ngay</Link>}
          />
        </main>
        <Footer />
      </div>
    );
  }

  const checkoutHref =
    activeShopId && selectedItems.length > 0
      ? `/thanh-toan?shop=${encodeURIComponent(activeShopId)}&items=${encodeURIComponent(selectedItems.map((i) => i.id).join(','))}`
      : '#';

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-black text-slate-900">Giỏ hàng ({cart.items.length} dòng sản phẩm)</h1>
            <p className="text-xs text-slate-500 mt-1">
              Mỗi lần đặt hàng thanh toán theo từng gian hàng; bạn có thể tick chọn riêng từng sản phẩm muốn mua.
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            {groups.map(([shopId, items]) => {
              const isSelected = activeShopId === shopId;
              const shopName = formatShopFallbackName(shopId, shopDirectory[shopId]?.name);
              return (
                <div key={shopId} className={`rounded-2xl border bg-white overflow-hidden transition ${isSelected ? 'border-indigo-300 ring-2 ring-indigo-100' : 'border-slate-100'}`}>
                  <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-slate-50">
                    <input
                      type="radio"
                      id={`shop-${shopId}`}
                      name="checkout-shop"
                      checked={isSelected}
                      onChange={() => selectShop(shopId)}
                      className="accent-indigo-600 w-4 h-4"
                      aria-label={`Chọn cửa hàng ${shopName} để thanh toán`}
                    />
                    <label htmlFor={`shop-${shopId}`} className="flex items-center gap-2 cursor-pointer min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-indigo-100 flex items-center justify-center text-xs font-black text-indigo-600 shrink-0" aria-hidden="true">
                        {shopName.charAt(0).toUpperCase()}
                      </span>
                      <Link href={`/cua-hang/${shopId}`} className="text-sm font-bold text-slate-900 hover:text-indigo-700 truncate">
                        {shopName}
                      </Link>
                    </label>
                    {isSelected && (
                      <span className="ml-auto text-xs font-semibold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full shrink-0">
                        Đang chọn
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100">
                    {items.map(item => {
                      const checked = isSelected && effectiveSelectedIds.includes(item.id);
                      const canSelect = item.availability === 'available' && Boolean(item.product);
                      return (
                        <div key={item.id} className="flex gap-3 sm:gap-4 px-4 sm:px-5 py-4 items-start">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!canSelect}
                            onChange={() => toggleCartItem(item)}
                            aria-label={`Chọn mua ${item.product?.name ?? 'sản phẩm'}`}
                            className="accent-indigo-600 w-4 h-4 mt-5 shrink-0"
                          />
                          <Link href={`/san-pham/${item.product_id}`} className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-slate-100">
                            <ProductThumbnail
                              src={item.product?.thumbnail_url}
                              alt={item.product?.name ?? 'Sản phẩm'}
                              className="w-full h-full"
                              fallbackTextClassName="text-xl"
                            />
                          </Link>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <Link href={`/san-pham/${item.product_id}`} className="text-sm font-semibold text-slate-900 hover:text-indigo-700 transition line-clamp-2">
                                  {item.product?.name ?? 'Sản phẩm không còn khả dụng'}
                                </Link>
                                {item.availability !== 'available' && (
                                  <span className="mt-1 inline-block text-xs font-medium text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                                    {availabilityLabel[item.availability]}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => void changeQuantity(item, 0)}
                                disabled={busy}
                                className="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                                aria-label={`Xóa ${item.product?.name ?? 'sản phẩm'}`}
                              >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => void changeQuantity(item, item.quantity - 1)}
                                  disabled={busy}
                                  className="w-9 h-9 flex items-center justify-center text-slate-600 hover:bg-slate-50 transition"
                                  aria-label="Giảm số lượng"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                                  </svg>
                                </button>
                                <span className="w-9 text-center text-sm font-semibold" aria-live="polite">{item.quantity}</span>
                                <button
                                  type="button"
                                  onClick={() => void changeQuantity(item, Math.min(10, item.quantity + 1))}
                                  disabled={busy || item.quantity >= 10}
                                  className="w-9 h-9 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
                                  aria-label="Tăng số lượng"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                                  </svg>
                                </button>
                              </div>
                              {item.product && (
                                <p className="text-sm font-black text-indigo-700">
                                  {formatVND((Number(item.product.price_amount) * Number(item.quantity)).toString())}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <div className="sticky top-24 rounded-2xl border border-slate-100 bg-white p-5 space-y-4 shadow-xs">
              <h2 className="font-bold text-slate-900">Tóm tắt đơn hàng</h2>

              {selectedItems.length === 0 ? (
                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                  Chọn ít nhất 1 sản phẩm khả dụng trong cùng một cửa hàng để tiến hành thanh toán.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 space-y-1.5">
                    {selectedItems.map(i => (
                      <div key={i.id} className="flex justify-between gap-2">
                        <span className="truncate">{i.product?.name} × {i.quantity}</span>
                        <span className="font-medium text-slate-700 shrink-0">
                          {formatVND((Number(i.product!.price_amount) * Number(i.quantity)).toString())}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 pt-3 flex justify-between font-black text-slate-900">
                    <span>Tổng tạm tính</span>
                    <span className="text-indigo-700">{formatVND(selectedTotal.toString())}</span>
                  </div>
                </div>
              )}

              <Link
                href={checkoutHref}
                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-5 py-3 font-bold text-sm transition shadow-sm ${
                  selectedItems.length > 0
                    ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                    : 'bg-slate-100 text-slate-400 pointer-events-none'
                }`}
                aria-disabled={selectedItems.length === 0}
                onClick={(e) => {
                  if (selectedItems.length === 0) {
                    e.preventDefault();
                    info('Vui lòng chọn ít nhất 1 sản phẩm để thanh toán.');
                  }
                }}
              >
                Tiến hành thanh toán ({selectedItems.length})
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </Link>

              <p className="text-[11px] text-slate-400 text-center">
                Các sản phẩm chưa chọn sẽ được giữ nguyên trong giỏ hàng của bạn.
              </p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
