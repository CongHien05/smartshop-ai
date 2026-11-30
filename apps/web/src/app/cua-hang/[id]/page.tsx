import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_SHOPS, MOCK_PRODUCT_CARDS, MOCK_CATEGORIES } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const shop = MOCK_SHOPS.find(s => s.id === id);
  if (!shop) return { title: 'Không tìm thấy cửa hàng' };
  return { title: `Cửa hàng ${shop.name}` };
}

export async function generateStaticParams() {
  return MOCK_SHOPS.map(s => ({ id: s.id }));
}

export default async function ShopPage({ params }: Props) {
  const { id } = await params;
  const shop = MOCK_SHOPS.find(s => s.id === id);
  if (!shop) notFound();

  const products = MOCK_PRODUCT_CARDS.filter(p => p.shop_id === id);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-6 lg:px-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-slate-500">
          <Link href="/" className="hover:text-indigo-600 transition">Trang chủ</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-medium">{shop.name}</span>
        </nav>

        {/* Shop header */}
        <div className="rounded-3xl bg-gradient-to-br from-indigo-700 to-violet-700 p-8 text-white mb-8">
          <div className="flex items-center gap-5">
            <div className="w-20 h-20 rounded-2xl bg-white/20 flex items-center justify-center text-4xl font-black shrink-0" aria-hidden="true">
              {shop.name.charAt(0)}
            </div>
            <div>
              <h1 className="text-2xl font-black">{shop.name}</h1>
              <p className="mt-1 text-indigo-200 text-sm">{products.length} sản phẩm đang bán</p>
              <div className="mt-2">
                <span className="inline-flex items-center gap-1 bg-white/20 rounded-full px-3 py-1 text-xs font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400" aria-hidden="true" />
                  Đang hoạt động
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Products */}
        <section aria-labelledby="shop-products-heading">
          <h2 id="shop-products-heading" className="text-xl font-black text-slate-900 mb-5">
            Sản phẩm của {shop.name}
          </h2>

          {products.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-100 py-16 text-center">
              <p className="text-slate-500">Cửa hàng chưa có sản phẩm nào.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {products.map(product => {
                const cat = MOCK_CATEGORIES.find(c => c.id === product.category_id);
                return (
                  <article key={product.id} className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg">
                    <Link href={`/san-pham/${product.id}`} aria-label={product.name}>
                      <div className="relative flex aspect-square items-center justify-center bg-gradient-to-br from-indigo-50 to-slate-100">
                        <span className="text-6xl font-black text-indigo-200 select-none group-hover:scale-110 transition-transform duration-300" aria-hidden="true">{product.name.charAt(0)}</span>
                        {!product.in_stock && (
                          <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
                            <span className="text-xs font-bold text-slate-500 bg-white px-2 py-1 rounded-full border">Hết hàng</span>
                          </div>
                        )}
                      </div>
                    </Link>
                    <div className="p-4">
                      <p className="text-xs text-slate-400">{cat?.name}</p>
                      <Link href={`/san-pham/${product.id}`}><h3 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 leading-5 min-h-10 hover:text-indigo-700 transition">{product.name}</h3></Link>
                      <p className="mt-2 text-base font-black text-indigo-700">{formatVND(product.price_amount)}</p>
                      <Link href={`/san-pham/${product.id}`}
                        className={`mt-3 flex w-full items-center justify-center rounded-xl px-3 py-2.5 text-xs font-bold transition ${product.in_stock ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-slate-100 text-slate-400 pointer-events-none'}`}
                        aria-disabled={!product.in_stock} tabIndex={product.in_stock ? 0 : -1}>
                        {product.in_stock ? 'Xem chi tiết' : 'Hết hàng'}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <div className="mt-10">
          <Link href="/san-pham" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-indigo-600 transition">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
            Quay lại danh sách sản phẩm
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
