"use client";

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { CATEGORY_ICONS } from '@/lib/mocks';
import type { ProductCard, Category, VideoCard, Page } from '@/lib/types';
import { formatVND, formatRelativeTime } from '@/lib/utils';

// ---- Product Card ----

function ProductCardUI({ product, categories }: { product: ProductCard; categories: Category[] }) {
  const category = categories.find(c => c.id === product.category_id);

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

function CategoryNav({ selected, onSelect, items }: { selected: string; onSelect: (id: string) => void; items: Category[] }) {
  const all = { id: '', name: 'Tất cả', slug: 'tat-ca' };
  const categories = [all, ...items];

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
  const feed = useBusinessQuery<Page<VideoCard>>('/videos/feed?limit=3');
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
        {(feed.data?.items ?? []).map(video => (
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

// ---- V3 Intelligent Decision Suite ----

function DecisionSuiteShowcase() {
  const features = [
    {
      href: '/video',
      badge: 'Video Commerce',
      title: 'Video Feed & Bằng chứng',
      desc: 'Xem video dọc 9:16, chạm mốc thời gian để kiểm chứng chi tiết sản phẩm.',
      iconPath: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      accent: 'from-indigo-500/15 to-violet-500/15 text-indigo-600',
    },
    {
      href: '/so-sanh',
      badge: 'Smart Compare',
      title: 'So sánh 2–4 Sản phẩm',
      desc: 'Đối chiếu thông số xác thực, phân tích đánh đổi (trade-offs) và xuất tóm tắt.',
      iconPath: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
      accent: 'from-violet-500/15 to-fuchsia-500/15 text-violet-600',
    },
    {
      href: '/ngan-sach',
      badge: 'Budget Guardian',
      title: 'Kiểm soát Ngân sách',
      desc: 'Đặt ngưỡng chi tiêu, phân bổ đơn theo từng Seller và cảnh báo vượt mức.',
      iconPath: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      accent: 'from-emerald-500/15 to-teal-500/15 text-emerald-600',
    },
    {
      href: '/ai-lab',
      badge: 'Research Lab',
      title: 'AI Evaluation Lab',
      desc: 'Đo lường Precision@4, NDCG@4 và tinh chỉnh trọng số xếp hạng trực tiếp.',
      iconPath: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
      accent: 'from-amber-500/15 to-orange-500/15 text-amber-600',
    },
  ];

  return (
    <section aria-labelledby="v3-suite-heading" className="scroll-mt-28">
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
          Hệ sinh thái quyết định thông minh V3
        </p>
        <h2 id="v3-suite-heading" className="mt-1 text-2xl font-black text-slate-900">
          Mua sắm minh bạch, có bằng chứng và kiểm soát ngân sách
        </h2>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <Link
            key={f.href}
            href={f.href}
            className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs hover:border-indigo-300 hover:shadow-lg hover:-translate-y-1 transition-all duration-200"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${f.accent} flex items-center justify-center`}>
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d={f.iconPath} />
                  </svg>
                </div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase tracking-wide">
                  {f.badge}
                </span>
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900 group-hover:text-indigo-600 transition">
                {f.title}
              </h3>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{f.desc}</p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center text-xs font-semibold text-indigo-600">
              <span>Khám phá ngay</span>
              <svg className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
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

  const categoryResult = useBusinessQuery<Page<Category>>('/categories');
  const categories = categoryResult.data?.items ?? [];
  const catalogue = useBusinessQuery<Page<ProductCard>>('/products' + (categoryId ? '?category_id=' + encodeURIComponent(categoryId) : ''));
  const products = useMemo(() => {
    let items = catalogue.data?.items ?? [];

    if (sort === 'price-asc') {
      items = [...items].sort((a, b) => Number(Number(a.price_amount) - Number(b.price_amount)));
    } else if (sort === 'price-desc') {
      items = [...items].sort((a, b) => Number(Number(b.price_amount) - Number(a.price_amount)));
    }
    return items;
  }, [catalogue.data, sort]);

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

            </div>
            <CategoryNav items={categories} selected={categoryId} onSelect={setCategoryId} />
          </section>

          {/* Products */}
          <section id="products" className="scroll-mt-28" aria-labelledby="products-heading">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-indigo-600">DÀNH CHO BẠN</p>
                <h2 id="products-heading" className="mt-1 text-2xl font-black text-slate-900">Sản phẩm nổi bật</h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  {products.length} sản phẩm{categoryId ? ` trong danh mục "${categories.find(c => c.id === categoryId)?.name}"` : ''}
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

            {catalogue.error || catalogue.loading ? <p role={catalogue.error ? 'alert' : 'status'}>{catalogue.error ?? 'Đang tải sản phẩm…'}</p> : products.length === 0 ? (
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
                  <ProductCardUI key={product.id} product={product} categories={categories} />
                ))}
              </div>
            )}
          </section>

          {/* Video Preview */}
          <VideoPreview />

          {/* V3 Intelligent Decision Suite */}
          <DecisionSuiteShowcase />

          {/* AI CTA */}
          <AiCta />
        </div>
      </main>
      <Footer />
    </div>
  );
}
