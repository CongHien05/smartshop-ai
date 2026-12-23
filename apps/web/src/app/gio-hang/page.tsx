"use client";

import { displayCatalogLabel } from '../../../../shared/defense-catalog';
import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { requestBusiness } from '@/lib/api/commerce';
import { formatVND } from '@/lib/utils';
import { EmptyState } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import type { Cart, CartItem, ProductDetail, ShopDetail } from '@/lib/types';



export default function CartPage() {
  const { success, info, error } = useToast();
  const initial = useBusinessQuery<Cart>('/cart');
  const [updated, setCart] = useState<Cart>();
  const [busy, setBusy] = useState(false);
  const cart = updated ?? initial.data ?? { items: [] };
  const [selectedShopId, setSelectedShopId] = useState<string>('');

  // Group by shop
  const groups = Object.entries(
    cart.items.reduce<Record<string, CartItem[]>>((acc, item) => {
      (acc[item.shop_id] ??= []).push(item);
      return acc;
    }, {})
  );

  async function changeQuantity(item: CartItem, quantity: number) {
    if (busy) return;
    setBusy(true);
    try {
      setCart(await requestBusiness<Cart>('/cart', { method: 'PUT', body: { product_id: item.product_id, quantity } }));
      if (quantity === 0) success('Đã xóa sản phẩm khỏi giỏ hàng.');
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'Không thể cập nhật giỏ hàng.');
    } finally {
      setBusy(false);
    }
  }

  const selectedItems = selectedShopId
    ? cart.items.filter(i => i.shop_id === selectedShopId && i.availability === 'available' && i.product)
    : [];

  const selectedTotal = selectedItems.reduce((sum, i) =>
    sum + Number(i.product!.price_amount) * Number(i.quantity), 0);

  const availabilityLabel: Record<string, string> = {
    available: 'Còn hàng',
    out_of_stock: 'Hết hàng',
    unavailable: 'Không khả dụng',
  };

  if (initial.loading || initial.error) return <main className="p-8" role={initial.error ? 'alert' : 'status'}>{initial.error ?? 'Đang tải giỏ hàng…'}</main>;

  if (cart.items.length === 0) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <EmptyState
            icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
            title="Giỏ hàng trống"
            description="Bạn chưa có sản phẩm nào trong giỏ hàng. Hãy khám phá sản phẩm ngay!"
            action={<Link href="/san-pham" className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition">Mua sắm ngay</Link>}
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
        <h1 className="text-2xl font-black text-slate-900 mb-6">Giỏ hàng ({cart.items.length} sản phẩm)</h1>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* Cart items */}
          <div className="space-y-5">
            {groups.map(([shopId, items]) => {

              const isSelected = selectedShopId === shopId;
              return (
                <div key={shopId} className={`rounded-2xl border bg-white overflow-hidden transition ${isSelected ? 'border-indigo-300 ring-2 ring-indigo-100' : 'border-slate-100'}`}>
                  {/* Shop header */}
                  <CartShopHeader shopId={shopId} isSelected={isSelected} onSelect={() => setSelectedShopId(shopId)} />

                  {/* Items */}
                  <div className="divide-y divide-slate-100">
                    {items.map(item => (
                      <div key={item.id} className="flex gap-4 px-5 py-4">
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-gradient-to-br from-indigo-50 to-slate-100 flex items-center justify-center shrink-0">
                          <CartThumbnail item={item} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link href={`/san-pham/${item.product_id}`} className="text-sm font-semibold text-slate-900 hover:text-indigo-700 transition line-clamp-2">
                                {item.product?.name ?? 'Sản phẩm không còn khả dụng'}
                              </Link>
                              {item.availability !== 'available' && (
                                <span className="mt-1 inline-block text-xs font-medium text-red-600 bg-red-50 px-2 py-0.5 rounded-full">{availabilityLabel[item.availability]}</span>
                              )}
                            </div>
                            <button onClick={() => void changeQuantity(item, 0)} disabled={busy} className="shrink-0 p-1 text-slate-300 hover:text-red-500 transition" aria-label={`Xóa ${item.product?.name}`}>
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                          </div>
                          <div className="mt-2 flex items-center justify-between">
                            <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden">
                              <button onClick={() => void changeQuantity(item, item.quantity - 1)} disabled={busy} className="w-8 h-8 flex items-center justify-center text-slate-500 hover:bg-slate-50 transition" aria-label="Giảm">
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" /></svg>
                              </button>
                              <span className="w-9 text-center text-sm font-semibold" aria-live="polite">{item.quantity}</span>
                              <button onClick={() => void changeQuantity(item, item.quantity + 1)} disabled={busy} className="w-8 h-8 flex items-center justify-center text-slate-500 hover:bg-slate-50 transition" aria-label="Tăng">
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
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
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary panel */}
          <div>
            <div className="sticky top-24 rounded-2xl border border-slate-100 bg-white p-5 space-y-4">
              <h2 className="font-bold text-slate-900">Tóm tắt đơn hàng</h2>

              {!selectedShopId && (
                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                  Chọn một cửa hàng ở bên trái để tiến hành thanh toán.
                </p>
              )}

              {selectedShopId && selectedItems.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 space-y-1">
                    {selectedItems.map(i => (
                      <div key={i.id} className="flex justify-between">
                        <span className="truncate max-w-36">{i.product?.name} × {i.quantity}</span>
                        <span className="font-medium text-slate-700">{formatVND((Number(i.product!.price_amount) * Number(i.quantity)).toString())}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 pt-3 flex justify-between font-black text-slate-900">
                    <span>Tổng cộng</span>
                    <span className="text-indigo-700">{formatVND(selectedTotal.toString())}</span>
                  </div>
                </div>
              )}

              <Link
                href={selectedShopId && selectedItems.length > 0 ? '/thanh-toan?shop=' + encodeURIComponent(selectedShopId) : '#'}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 font-bold text-sm transition shadow-sm ${selectedShopId && selectedItems.length > 0 ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-slate-100 text-slate-400 pointer-events-none'}`}
                aria-disabled={!selectedShopId || selectedItems.length === 0}
                onClick={(e) => {
                  if (!selectedShopId) { e.preventDefault(); info('Vui lòng chọn shop để thanh toán.'); }
                }}
              >
                Tiến hành thanh toán
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
              </Link>

              <p className="text-xs text-slate-400 text-center italic">Thanh toán thử nghiệm</p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function CartShopHeader({ shopId, isSelected, onSelect }: {
  shopId: string;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { data } = useBusinessQuery<ShopDetail>(`/shops/${encodeURIComponent(shopId)}?limit=1`);
  const shopName = displayCatalogLabel(data?.shop.name.trim() || 'Cửa hàng');
  return (
    <div className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-100 bg-slate-50">
      <input
        type="radio"
        id={`shop-${shopId}`}
        name="checkout-shop"
        checked={isSelected}
        onChange={onSelect}
        className="accent-indigo-600"
        aria-label={`Chọn ${shopName} để thanh toán`}
      />
      <label htmlFor={`shop-${shopId}`} className="flex items-center gap-2 cursor-pointer">
        <span className="w-7 h-7 rounded-lg bg-indigo-100 flex items-center justify-center text-xs font-black text-indigo-600" aria-hidden="true">{shopName.charAt(0).toUpperCase()}</span>
        <span className="text-sm font-bold text-slate-900">{shopName}</span>
      </label>
      {isSelected && <span className="ml-auto text-xs font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">Đã chọn thanh toán</span>}
    </div>
  );
}

function CartThumbnail({ item }: { item: CartItem }) {
  const product = item.product;
  const { data } = useBusinessQuery<ProductDetail>(
    product && !product.thumbnail_url ? `/products/${encodeURIComponent(product.id)}` : null,
  );
  return (
    <ProductThumbnail
      name={product?.name ?? 'Sản phẩm không còn khả dụng'}
      thumbnailUrl={product?.thumbnail_url ?? data?.thumbnail_url ?? null}
      initialClassName="text-2xl font-black text-indigo-200"
    />
  );
}
