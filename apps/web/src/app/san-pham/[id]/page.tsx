import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_PRODUCTS, MOCK_CATEGORIES, MOCK_SHOPS } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import ProductActions from './ProductActions';
import ProductV3Insights from './ProductV3Insights';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const product = MOCK_PRODUCTS.find(p => p.id === id);
  if (!product) return { title: 'Không tìm thấy sản phẩm' };
  return { title: product.name, description: product.description ?? undefined };
}

export async function generateStaticParams() {
  return MOCK_PRODUCTS.map(p => ({ id: p.id }));
}

export default async function ProductDetailPage({ params }: Props) {
  const { id } = await params;
  const product = MOCK_PRODUCTS.find(p => p.id === id);

  if (!product) notFound();

  const category = MOCK_CATEGORIES.find(c => c.id === product.category_id);
  const shop = MOCK_SHOPS.find(s => s.id === product.shop_id);
  const attrs = Object.entries(product.attributes ?? {});

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-6 lg:px-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-slate-500 flex-wrap">
          <Link href="/" className="hover:text-indigo-600 transition">Trang chủ</Link>
          <span aria-hidden="true">/</span>
          <Link href="/san-pham" className="hover:text-indigo-600 transition">Sản phẩm</Link>
          {category && (
            <>
              <span aria-hidden="true">/</span>
              <Link href={`/san-pham?category_slug=${category.slug}`} className="hover:text-indigo-600 transition">{category.name}</Link>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-medium truncate max-w-48">{product.name}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[1fr_420px]">
          {/* Image gallery */}
          <div>
            <div className="aspect-square rounded-3xl bg-gradient-to-br from-indigo-50 to-slate-100 flex items-center justify-center overflow-hidden border border-slate-100">
              <span className="text-[8rem] font-black text-indigo-200 select-none" aria-hidden="true">{product.name.charAt(0)}</span>
            </div>
            {/* Thumbnails placeholder */}
            <div className="mt-4 flex gap-3">
              {[0, 1, 2].map(i => (
                <div key={i} className={`w-20 h-20 rounded-xl bg-gradient-to-br from-indigo-50 to-slate-100 border-2 flex items-center justify-center ${i === 0 ? 'border-indigo-500' : 'border-slate-200'}`}>
                  <span className="text-2xl font-black text-indigo-200 select-none" aria-hidden="true">{product.name.charAt(0)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Product info */}
          <div className="space-y-6">
            {/* Category & shop */}
            <div className="flex items-center gap-2 flex-wrap">
              {category && (
                <Link href={`/san-pham?category_slug=${category.slug}`} className="text-xs font-semibold bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full hover:bg-indigo-100 transition">
                  {category.name}
                </Link>
              )}
              {product.in_stock ? (
                <span className="text-xs font-semibold bg-green-50 text-green-700 px-2.5 py-1 rounded-full">Còn hàng</span>
              ) : (
                <span className="text-xs font-semibold bg-red-50 text-red-700 px-2.5 py-1 rounded-full">Hết hàng</span>
              )}
            </div>

            {/* Name */}
            <h1 className="text-2xl font-black text-slate-900 leading-tight sm:text-3xl">{product.name}</h1>

            {/* Price */}
            <div>
              <p className="text-3xl font-black text-indigo-700">{formatVND(product.price_amount)}</p>
              <p className="mt-1 text-xs text-slate-400 italic">Giá đã bao gồm VAT · Demo</p>
            </div>

            {/* Actions (interactive — client component) */}
            <ProductActions product={product} />

            {/* V3 Insights: Compare, Budget Fit, Video Evidence */}
            <ProductV3Insights product={product} />

            {/* Shop info */}
            {shop && (
              <div className="rounded-2xl border border-slate-100 bg-white p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center shrink-0">
                  <span className="text-lg font-black text-indigo-600" aria-hidden="true">{shop.name.charAt(0)}</span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Cửa hàng</p>
                  <p className="font-semibold text-slate-900 truncate">{shop.name}</p>
                </div>
                <Link href={`/cua-hang/${shop.id}`} className="ml-auto shrink-0 text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition">Xem shop →</Link>
              </div>
            )}
          </div>
        </div>

        {/* Description */}
        {product.description && (
          <section aria-labelledby="desc-heading" className="mt-10">
            <h2 id="desc-heading" className="text-lg font-bold text-slate-900 mb-4">Mô tả sản phẩm</h2>
            <div className="rounded-2xl bg-white border border-slate-100 p-6 text-sm text-slate-700 leading-7 whitespace-pre-line">
              {product.description}
            </div>
          </section>
        )}

        {/* Attributes */}
        {attrs.length > 0 && (
          <section aria-labelledby="attrs-heading" className="mt-8">
            <h2 id="attrs-heading" className="text-lg font-bold text-slate-900 mb-4">Thông số kỹ thuật</h2>
            <div className="rounded-2xl bg-white border border-slate-100 overflow-hidden">
              <table className="w-full text-sm">
                <tbody>
                  {attrs.map(([key, val], i) => (
                    <tr key={key} className={i % 2 === 0 ? 'bg-slate-50' : 'bg-white'}>
                      <th scope="row" className="px-5 py-3 text-left text-slate-500 font-medium w-40 capitalize">{key.replace(/_/g, ' ')}</th>
                      <td className="px-5 py-3 text-slate-900 font-medium">
                        {Array.isArray(val) ? val.join(', ') : String(val)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Back link */}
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
