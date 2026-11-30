"use client";

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_PRODUCT_CARDS, MOCK_CATEGORIES, MOCK_VIDEO_CARDS, CATEGORY_ICONS } from '@/lib/mocks';
import { formatVND, formatRelativeTime } from '@/lib/utils';
import { SkeletonCard } from '@/components/ui/index';

// ---- Product Card ----

function ProductCardUI({ product }: { product: (typeof MOCK_PRODUCT_CARDS)[0] }) {
  const category = MOCK_CATEGORIES.find(c => c.id === product.category_id);

  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg">
      <Link href={`/san-pham/${product.id}`} className="block" aria-label={product.name}>
        <div className="relative flex aspect-square items-center justify-center bg-gradient-to-br from-indigo-50 to-slate-100 overflow-hidden">
          {/* Product image placeholder — gradient with initials */}
          <div className="text-5xl font-black text-indigo-200 select-none group-hover:scale-110 transition-transform duration-300">
            {product.name.charAt(0)}
          </div>
          {!product.in_stock && (
            <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
              <span className="text-xs font-bold text-slate-500 bg-white px-2 py-1 rounded-full border">Hết hàng</span>
            </div>
          )}
          {product.in_stock && (
            <span className="absolute top-3 right-3 w-2 h-2 rounded-full bg-green-400" title="Còn hàng" aria-label="Còn hàng" />
          )}
        </div>
      </Link>
      <div className="p-4">
        <p className="text-xs text-slate-400 font-medium">{category?.name}</p>
        <Link href={`/san-pham/${product.id}`}>
          <h3 className="mt-1.5 line-clamp-2 text-sm font-semibold text-slate-900 leading-5 min-h-10 hover:text-indigo-700 transition">
            {product.name}
          </h3>
        </Link>
        <p className="mt-2.5 text-base font-black text-indigo-700">
          {formatVND(product.price_amount)}
        </p>
        <Link
          href={`/san-pham/${product.id}`}
          className={[
            'mt-3 flex w-full items-center justify-center rounded-xl px-3 py-2.5 text-xs font-bold transition-all duration-150',
            product.in_stock
              ? 'bg-indigo-600 text-white hover:bg-indigo-700'
              : 'bg-slate-100 text-slate-400 cursor-not-allowed pointer-events-none',
          ].join(' ')}
          aria-disabled={!product.in_stock}
          tabIndex={product.in_stock ? 0 : -1}
        >
          {product.in_stock ? 'Xem chi tiết' : 'Hết hàng'}
        </Link>
      </div>
    </article>
  );
}

// ---- Category Grid ----

function CategoryNav({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const all = { id: '', name: 'Tất cả', slug: 'tat-ca' };
  const categories = [all, ...MOCK_CATEGORIES];

  return (
    <nav aria-label="Danh mục sản phẩm" className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
      {categories.map(cat => {
        const icon = cat.slug ? CATEGORY_ICONS[cat.slug] : '🛍️';
        const isActive = selected === cat.id;
        return (
          <button
            key={cat.id}
            onClick={() => onSelect(cat.id)}
            aria-pressed={isActive}
            className={[
              'shrink-0 flex flex-col items-center gap-1.5 rounded-2xl border px-4 py-3 text-center transition hover:-translate-y-0.5',
              isActive
                ? 'border-indigo-400 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
            ].join(' ')}
          >
            <span className="text-2xl" aria-hidden="true">{icon}</span>
            <span className="text-xs font-semibold whitespace-nowrap">{cat.name}</span>
          </button>
        );
      })}
    </nav>
  );
}

// ---- Hero Section ----

function Hero() {
  return (
    <section aria-labelledby="hero-heading" className="grid gap-4 lg:grid-cols-[1.8fr_1fr]">
      {/* Main hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-600 p-8 text-white sm:p-12">
        <div className="relative z-10 max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1.5 text-xs font-bold tracking-wide">
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z" />
            </svg>
            TRẢI NGHIỆM MUA SẮM THÔNG MINH
          </span>
          <h1 id="hero-heading" className="mt-6 text-4xl font-black leading-tight sm:text-5xl">
            Mua sắm thông minh.
            <br />
            <span className="text-indigo-200">Khám phá khác biệt.</span>
          </h1>
          <p className="mt-5 text-sm leading-7 text-indigo-100 sm:text-base">
            Khám phá sản phẩm, xem video mua sắm và nhận gợi ý từ trợ lý AI trên một nền tảng duy nhất.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="#products"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 font-bold text-indigo-700 shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
            >
              Khám phá ngay
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </Link>
            <Link
              href="/ai"
              className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3 font-semibold text-white backdrop-blur transition hover:bg-white/20"
            >
              Hỏi AI ngay
            </Link>
          </div>
        </div>
        {/* Decorative background */}
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-8 w-64 h-64 rounded-full bg-white/5 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-48 h-48 rounded-full bg-fuchsia-500/20 blur-3xl" />
      </div>

      {/* Feature cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <Link href="/video" className="group flex items-center justify-between rounded-3xl bg-gradient-to-br from-amber-100 to-orange-50 p-6 hover:-translate-y-0.5 transition-all duration-200 hover:shadow-md">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-800">Khám phá</p>
            <h2 className="mt-2 text-xl font-black text-amber-900">Video Shopping</h2>
            <p className="mt-1.5 text-sm text-amber-800/75 leading-5">Xem video, tìm sản phẩm yêu thích</p>
          </div>
          <div className="text-5xl group-hover:scale-110 transition-transform duration-200 select-none" aria-hidden="true">🎬</div>
        </Link>

        <Link href="/ai" className="group flex items-center justify-between rounded-3xl bg-gradient-to-br from-indigo-100 to-violet-50 p-6 hover:-translate-y-0.5 transition-all duration-200 hover:shadow-md">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-800">Trợ lý của bạn</p>
            <h2 className="mt-2 text-xl font-black text-indigo-900">AI Shopping</h2>
            <p className="mt-1.5 text-sm text-indigo-800/75 leading-5">Tìm sản phẩm theo nhu cầu</p>
          </div>
          <div className="text-5xl group-hover:scale-110 transition-transform duration-200 select-none" aria-hidden="true">🤖</div>
        </Link>
      </div>
    </section>
  );
}

// ---- Video Preview ----

function VideoPreview() {
  return (
    <section aria-labelledby="video-preview-heading" className="scroll-mt-28">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <p className="text-sm font-bold text-indigo-600">XEM NGAY</p>
          <h2 id="video-preview-heading" className="mt-1 text-2xl font-black text-slate-900">Video Shopping</h2>
          <p className="mt-1.5 text-sm text-slate-500">Khám phá sản phẩm qua video ngắn của các Seller</p>
        </div>
        <Link href="/video" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition">
          Xem tất cả →
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MOCK_VIDEO_CARDS.slice(0, 3).map(video => (
          <Link
            key={video.id}
            href={`/video/${video.id}`}
            className="group relative overflow-hidden rounded-2xl bg-slate-900 aspect-[9/16] max-h-64 sm:max-h-none sm:aspect-video flex items-end hover:shadow-xl transition-all duration-200"
            aria-label={video.caption ?? 'Video Shopping'}
          >
            {/* Video placeholder bg */}
            <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-900">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-14 h-14 rounded-full bg-white/10 flex items-center justify-center group-hover:bg-white/20 transition">
                  <svg className="w-6 h-6 text-white ml-1" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5v14l11-7L8 5z" />
                  </svg>
                </div>
              </div>
            </div>
            {/* Caption */}
            <div className="relative z-10 p-4 bg-gradient-to-t from-black/80 to-transparent w-full">
              <p className="text-xs text-white/70">{formatRelativeTime(video.published_at)}</p>
              <p className="mt-1 text-sm font-semibold text-white line-clamp-2 leading-5">{video.caption}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ---- AI CTA ----

function AiCta() {
  return (
    <section aria-labelledby="ai-cta-heading" className="rounded-3xl bg-gradient-to-r from-indigo-700 to-violet-700 p-8 text-white sm:p-12">
      <div className="max-w-2xl">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1.5 text-xs font-bold mb-6">
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2l1.5 4.5L18 8l-4.5 1.5L12 14l-1.5-4.5L6 8l4.5-1.5L12 2z" />
          </svg>
          TRỢ LÝ AI CÁ NHÂN
        </div>
        <h2 id="ai-cta-heading" className="text-3xl font-black sm:text-4xl">
          Trò chuyện với AI để tìm sản phẩm hoàn hảo
        </h2>
        <p className="mt-4 text-indigo-100 leading-7">
          Chỉ cần mô tả nhu cầu và ngân sách, trợ lý AI sẽ gợi ý những sản phẩm phù hợp nhất từ danh mục của chúng tôi.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/ai"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 font-bold text-indigo-700 shadow-lg hover:-translate-y-0.5 transition-all"
          >
            Bắt đầu ngay
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </Link>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          {[
            'Tai nghe dưới 500k',
            'Đồ dùng nhà bếp cho gia đình',
            'Quà tặng sinh nhật dưới 1 triệu',
            'Áo thun đi làm',
          ].map(q => (
            <Link
              key={q}
              href={`/ai?q=${encodeURIComponent(q)}`}
              className="rounded-full border border-white/30 bg-white/10 px-4 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition"
            >
              &ldquo;{q}&rdquo;
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// HOME PAGE
// ============================================================

export default function HomePage() {
  const [categoryId, setCategoryId] = useState('');
  const [sort, setSort] = useState<'popular' | 'price-asc' | 'price-desc'>('popular');

  const products = useMemo(() => {
    let items = MOCK_PRODUCT_CARDS;
    if (categoryId) items = items.filter(p => p.category_id === categoryId);

    if (sort === 'price-asc') {
      items = [...items].sort((a, b) => Number(Number(a.price_amount) - Number(b.price_amount)));
    } else if (sort === 'price-desc') {
      items = [...items].sort((a, b) => Number(Number(b.price_amount) - Number(a.price_amount)));
    }
    return items;
  }, [categoryId, sort]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <div className="mx-auto max-w-7xl space-y-14 px-4 py-8 lg:px-8">
          {/* Hero */}
          <Hero />

          {/* Categories */}
          <section aria-labelledby="categories-heading">
            <div className="mb-5 flex items-end justify-between">
              <div>
                <p className="text-sm font-bold text-indigo-600">DANH MỤC</p>
                <h2 id="categories-heading" className="mt-1 text-2xl font-black text-slate-900">Khám phá danh mục</h2>
              </div>
              <span className="text-xs text-slate-400 italic">Dữ liệu demo</span>
            </div>
            <CategoryNav selected={categoryId} onSelect={setCategoryId} />
          </section>

          {/* Products */}
          <section id="products" className="scroll-mt-28" aria-labelledby="products-heading">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-indigo-600">DÀNH CHO BẠN</p>
                <h2 id="products-heading" className="mt-1 text-2xl font-black text-slate-900">Sản phẩm nổi bật</h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  {products.length} sản phẩm{categoryId ? ` trong danh mục "${MOCK_CATEGORIES.find(c => c.id === categoryId)?.name}"` : ' trong dữ liệu demo'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="sort-select" className="text-sm text-slate-500 sr-only">Sắp xếp</label>
                <select
                  id="sort-select"
                  value={sort}
                  onChange={e => setSort(e.target.value as typeof sort)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition"
                >
                  <option value="popular">Phổ biến nhất</option>
                  <option value="price-asc">Giá thấp đến cao</option>
                  <option value="price-desc">Giá cao đến thấp</option>
                </select>
              </div>
            </div>

            {products.length === 0 ? (
              <div className="rounded-2xl bg-white py-16 text-center border border-slate-100">
                <svg className="mx-auto w-12 h-12 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7 7 0 115.65 5.65a7 7 0 0111.0 11.0z" />
                </svg>
                <p className="mt-4 font-semibold text-slate-700">Không tìm thấy sản phẩm</p>
                <p className="mt-2 text-sm text-slate-500">Hãy thử danh mục khác hoặc xóa bộ lọc.</p>
                <button onClick={() => setCategoryId('')} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition">
                  Xem tất cả
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4">
                {products.map(product => (
                  <ProductCardUI key={product.id} product={product} />
                ))}
              </div>
            )}
          </section>

          {/* Video Preview */}
          <VideoPreview />

          {/* AI CTA */}
          <AiCta />
        </div>
      </main>
      <Footer />
    </div>
  );
}
