"use client";

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ProductPhoto from '@/components/noel/ProductPhoto';
import { MOCK_SHOPS } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import { parseVndInteger } from '@/lib/commerce-store';
import { EmptyState, Button } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import type { CartItem } from '@/lib/types';

export default function CartPage() {
  const router = useRouter();
  const { success, info, warning } = useToast();
  const {
    hydrated,
    cartItems,
    totalCartQty,
    selectedCartItemIds,
    toggleSelectCartItem,
    selectAvailableItemsInShop,
    setSelectedCartItemIds,
    updateCartQty,
    removeCartItem,
    loadSampleDemoCart,
  } = useWebCommerce();

  const groups = Object.entries(
    cartItems.reduce<Record<string, CartItem[]>>((acc, item) => {
      (acc[item.shop_id] ??= []).push(item);
      return acc;
    }, {})
  );

  const selectedItems = cartItems.filter(
    (i) =>
      selectedCartItemIds.includes(i.id) &&
      i.availability === 'available' &&
      Boolean(i.product?.in_stock)
  );

  const selectedShopIds = Array.from(new Set(selectedItems.map((i) => i.shop_id)));
  const selectedTotal = selectedItems.reduce(
    (sum, i) => sum + parseVndInteger(i.product?.price_amount) * i.quantity,
    0
  );
  const cartTotalAll = cartItems.reduce(
    (sum, i) => sum + parseVndInteger(i.product?.price_amount) * i.quantity,
    0
  );

  const availabilityLabel: Record<string, string> = {
    available: 'Còn hàng',
    out_of_stock: 'Hết hàng',
    unavailable: 'Ngừng bán',
  };

  function handleRemove(item: CartItem) {
    removeCartItem(item.id);
    success(`Đã xóa "${item.product?.name ?? item.product_id}" khỏi giỏ hàng.`);
  }

  function handleToggleItem(itemId: string) {
    const res = toggleSelectCartItem(itemId);
    if (res.blocked) {
      warning('Sản phẩm này hiện hết hàng hoặc ngừng bán, không thể chọn thanh toán.');
    } else if (res.switchedShop) {
      info('Đã chuyển sang cửa hàng mới (mỗi đơn thanh toán thuộc 1 Seller).');
    }
  }

  function handleProceedCheckout() {
    if (selectedItems.length === 0) {
      info('Vui lòng tick chọn ít nhất 1 sản phẩm còn hàng để thanh toán.');
      return;
    }
    const ids = selectedItems.map((i) => i.id);
    setSelectedCartItemIds(ids);
    router.push(`/thanh-toan?items=${encodeURIComponent(ids.join(','))}`);
  }

  if (!hydrated) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-12 lg:px-8">
          <div className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
        </main>
        <Footer />
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <EmptyState
            icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
            title="Giỏ hàng trống"
            description="Bạn chưa có sản phẩm nào trong giỏ hàng. Hãy khám phá sản phẩm hoặc tải giỏ mẫu Demo để trải nghiệm!"
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/san-pham"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
                >
                  Mua sắm ngay
                </Link>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    loadSampleDemoCart();
                    info('Đã tải giỏ hàng mẫu Demo (2 cửa hàng).');
                  }}
                >
                  Tải giỏ mẫu Demo
                </Button>
              </div>
            }
          />
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-slate-900">
              Giỏ hàng ({totalCartQty} sản phẩm)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Tick chọn từng sản phẩm muốn thanh toán trong cùng 1 cửa hàng — các món chưa chọn sẽ được giữ nguyên sau khi đặt đơn.
            </p>
          </div>
          <Link
            href="/san-pham"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            + Tiếp tục mua sắm
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          {/* Cart items grouped by Seller */}
          <div className="space-y-5">
            {groups.map(([shopId, items]) => {
              const shop = MOCK_SHOPS.find((s) => s.id === shopId);
              const availableInShop = items.filter(
                (i) => i.availability === 'available' && Boolean(i.product?.in_stock)
              );
              const selectedInShop = availableInShop.filter((i) =>
                selectedCartItemIds.includes(i.id)
              );
              const allAvailSelected =
                availableInShop.length > 0 && selectedInShop.length === availableInShop.length;
              const isActiveShop = selectedInShop.length > 0;

              return (
                <div
                  key={shopId}
                  className={`rounded-2xl border bg-white overflow-hidden transition ${
                    isActiveShop ? 'border-indigo-300 ring-2 ring-indigo-100' : 'border-slate-100'
                  }`}
                >
                  {/* Shop header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100 bg-slate-50">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-7 h-7 rounded-lg bg-indigo-100 flex items-center justify-center text-xs font-black text-indigo-600"
                        aria-hidden="true"
                      >
                        {shop?.name.charAt(0) ?? 'S'}
                      </span>
                      <div>
                        <span className="text-sm font-bold text-slate-900">
                          {shop?.name ?? shopId}
                        </span>
                        <span className="ml-2 text-xs text-slate-400">
                          (1 Seller / 1 Đơn)
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={availableInShop.length === 0}
                      onClick={() => selectAvailableItemsInShop(shopId)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition disabled:opacity-40 ${
                        allAvailSelected
                          ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                          : 'bg-white border border-slate-200 text-slate-700 hover:border-indigo-300'
                      }`}
                    >
                      {allAvailSelected
                        ? `✓ Đã chọn hết (${availableInShop.length})`
                        : `Chọn tất cả còn hàng (${availableInShop.length})`}
                    </button>
                  </div>

                  {/* Items */}
                  <div className="divide-y divide-slate-100">
                    {items.map((item) => {
                      const isAvailable =
                        item.availability === 'available' && Boolean(item.product?.in_stock);
                      const isChecked = isAvailable && selectedCartItemIds.includes(item.id);
                      const unitVnd = parseVndInteger(item.product?.price_amount);

                      return (
                        <div
                          key={item.id}
                          className={`flex items-start gap-3.5 px-5 py-4 ${!isAvailable ? 'bg-slate-50/70 opacity-75' : ''}`}
                        >
                          <div className="pt-1">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={!isAvailable}
                              onChange={() => handleToggleItem(item.id)}
                              className="w-4 h-4 accent-indigo-600 cursor-pointer disabled:cursor-not-allowed"
                              aria-label={`Chọn ${item.product?.name ?? item.product_id} để thanh toán`}
                            />
                          </div>

                          <ProductPhoto
                            productId={item.product_id}
                            productName={item.product?.name ?? item.product_id}
                            imageUrl={item.product?.thumbnail_url ?? null}
                            className="w-16 h-16 rounded-xl shrink-0"
                            imgClassName="p-1.5"
                          />

                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                {item.product ? (
                                  <Link
                                    href={`/san-pham/${item.product_id}`}
                                    className="text-sm font-semibold text-slate-900 hover:text-indigo-700 transition line-clamp-2"
                                  >
                                    {item.product.name}
                                  </Link>
                                ) : (
                                  <p className="text-sm font-semibold text-slate-500">
                                    Sản phẩm không còn khả dụng ({item.product_id})
                                  </p>
                                )}
                                {!isAvailable && (
                                  <span className="mt-1 inline-block text-xs font-medium text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                                    {availabilityLabel[item.availability] ?? 'Không khả dụng'} · Không thể chọn
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemove(item)}
                                className="shrink-0 p-1.5 text-slate-400 hover:text-red-500 transition rounded-lg hover:bg-red-50"
                                aria-label={`Xóa ${item.product?.name ?? item.product_id}`}
                              >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                              </button>
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden bg-white">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(item.id, item.quantity - 1)}
                                  className="w-8 h-8 flex items-center justify-center text-slate-500 hover:bg-slate-50 transition"
                                  aria-label={`Giảm số lượng ${item.product?.name ?? 'sản phẩm'}`}
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" /></svg>
                                </button>
                                <span className="w-9 text-center text-sm font-semibold" aria-live="polite">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={!isAvailable || item.quantity >= 10}
                                  onClick={() => updateCartQty(item.id, item.quantity + 1)}
                                  className="w-8 h-8 flex items-center justify-center text-slate-500 hover:bg-slate-50 disabled:opacity-40 transition"
                                  aria-label={`Tăng số lượng ${item.product?.name ?? 'sản phẩm'}`}
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                                </button>
                              </div>
                              {item.product && (
                                <div className="text-right">
                                  <p className="text-sm font-black text-indigo-700">
                                    {formatVND(String(unitVnd * item.quantity))}
                                  </p>
                                  {item.quantity > 1 && (
                                    <p className="text-[11px] text-slate-400">
                                      {formatVND(String(unitVnd))} × {item.quantity}
                                    </p>
                                  )}
                                </div>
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

          {/* Summary panel */}
          <div>
            <div className="sticky top-24 rounded-2xl border border-slate-100 bg-white p-5 space-y-4">
              <h2 className="font-bold text-slate-900">Tóm tắt thanh toán</h2>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs border border-slate-100">
                <span className="text-slate-600">
                  Tổng giỏ hàng ({cartItems.length} dòng · {totalCartQty} SP)
                </span>
                <span className="font-extrabold text-slate-900">
                  {formatVND(String(cartTotalAll))}
                </span>
              </div>

              {selectedItems.length === 0 ? (
                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                  Tick chọn từng sản phẩm ở bên trái để thanh toán (mỗi đơn thuộc 1 Seller).
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-indigo-700">
                    Cửa hàng: {MOCK_SHOPS.find((s) => s.id === selectedShopIds[0])?.name ?? selectedShopIds[0]}
                  </p>
                  <div className="text-xs text-slate-600 space-y-1.5">
                    {selectedItems.map((i) => (
                      <div key={i.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          {i.product?.name} × {i.quantity}
                        </span>
                        <span className="font-medium text-slate-800 shrink-0">
                          {formatVND(String(parseVndInteger(i.product?.price_amount) * i.quantity))}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 pt-3 flex justify-between font-black text-slate-900">
                    <span>Tổng đã chọn ({selectedItems.length} dòng)</span>
                    <span className="text-indigo-700">{formatVND(String(selectedTotal))}</span>
                  </div>
                </div>
              )}

              <Button
                fullWidth
                disabled={selectedItems.length === 0 || selectedShopIds.length > 1}
                onClick={handleProceedCheckout}
              >
                {selectedItems.length > 0
                  ? `Thanh toán (${selectedItems.length} món)`
                  : 'Chọn sản phẩm để thanh toán'}
              </Button>

              <p className="text-xs text-slate-400 text-center italic">
                Demo — Chỉ xóa đúng sản phẩm đã thanh toán khỏi giỏ hàng
              </p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
