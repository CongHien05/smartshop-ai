"use client";

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useAuth } from '@/components/auth/AuthProvider';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { requestBusiness } from '@/lib/api/commerce';
import { mergeUniqueById } from '@/lib/catalog-helpers';
import {
  LOCAL_PREFS_EVENT,
  readScopedLocalState,
  toggleWishlistItem,
} from '@/lib/local-preferences';
import type { ProductCard, Category, VideoCard, Page } from '@/lib/types';
import { formatVND, formatRelativeTime } from '@/lib/utils';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { ErrorRetryCard, ProductGridSkeleton } from '@/components/ui/PageState';

// ---- Product Card ----

function ProductCardUI({
  product,
  categories,
  wishlisted,
  onToggleWishlist,
}: {
  product: ProductCard;
  categories: Category[];
  wishlisted: boolean;
  onToggleWishlist: (id: string) => void;
}) {
  const category = categories.find(c => c.id === product.category_id);

  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md flex flex-col">
      <div className="relative aspect-square overflow-hidden bg-slate-50">
        <Link href={`/san-pham/${product.id}`} className="block w-full h-full" aria-label={product.name}>
          <ProductThumbnail
            src={product.thumbnail_url}
            alt={product.name}
            className="w-full h-full"
            imgClassName="group-hover:scale-105 transition-transform duration-300"
            fallbackTextClassName="text-5xl"
          />
        </Link>
        {!product.in_stock && (
          <div className="pointer-events-none absolute inset-0 bg-white/65 flex items-center justify-center">
            <span className="text-xs font-bold text-slate-600 bg-white px-2.5 py-1 rounded-full border border-slate-200 shadow-xs">
              Hết hàng
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={wishlisted ? `Bỏ lưu ${product.name}` : `Lưu ${product.name} vào yêu thích`}
          aria-pressed={wishlisted}
          className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-white/90 hover:bg-white shadow-sm flex items-center justify-center transition"
        >
          <svg
            className={`w-4 h-4 transition ${wishlisted ? 'text-rose-500 fill-rose-500' : 'text-slate-500'}`}
            fill={wishlisted ? 'currentColor' : 'none'}
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </button>
      </div>

      <div className="p-3.5 sm:p-4 flex flex-col flex-1">
        <p className="text-xs text-slate-400 font-medium truncate">{category?.name ?? 'Danh mục'}</p>
        <Link href={`/san-pham/${product.id}`}>
          <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 leading-5 min-h-10 hover:text-indigo-700 transition">
            {product.name}
          </h3>
        </Link>
        <p className="mt-2 text-base font-black text-indigo-700">
          {formatVND(product.price_amount)}
        </p>
        <Link
          href={`/san-pham/${product.id}`}
          className={[
            'mt-auto pt-3',
          ].join(' ')}
        >
          <span
            className={[
              'flex w-full min-h-10 items-center justify-center rounded-xl px-3 py-2 text-xs font-bold transition-all duration-150',
              product.in_stock
                ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                : 'bg-slate-100 text-slate-500 hover:bg-slate-200',
            ].join(' ')}
          >
            {product.in_stock ? 'Xem chi tiết' : 'Hết hàng · Xem thông tin'}
          </span>
        </Link>
      </div>
    </article>
  );
}

// ---- Category Grid ----

function CategoryNav({ selected, onSelect, items }: { selected: string; onSelect: (id: string) => void; items: Category[] }) {
  const categories = [{ id: '', name: 'Tất cả', slug: 'tat-ca' }, ...items];

  return (
    <nav aria-label="Danh mục sản phẩm" className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
      {categories.map(cat => {
        const isActive = selected === cat.id;
        return (
          <button
            key={cat.id || 'all'}
            type="button"
            onClick={() => onSelect(cat.id)}
            aria-pressed={isActive}
            className={[
              'shrink-0 min-h-10 rounded-full border px-4 py-2 text-xs sm:text-sm font-semibold transition whitespace-nowrap',
              isActive
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700',
            ].join(' ')}
          >
            {cat.name}
          </button>
        );
      })}
    </nav>
  );
}

// ---- Editorial Hero Section (Showcases real products from API) ----

function Hero({ featuredProducts }: { featuredProducts: ProductCard[] }) {
  const previewProducts = featuredProducts.filter((p) => p.thumbnail_url).slice(0, 4);

  return (
    <section aria-labelledby="hero-heading" className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
      <div className="relative overflow-hidden rounded-3xl bg-slate-950 p-7 text-white sm:p-10 flex flex-col justify-between">
        <div className="relative z-10 max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1 text-xs font-semibold tracking-wide text-indigo-200">
            Video Shopping 9:16 · Trợ lý AI SmartShop
          </span>
          <h1 id="hero-heading" className="mt-5 text-3xl font-black leading-tight sm:text-5xl tracking-tight">
            Mua sắm thông minh.
            <br />
            <span className="text-indigo-300">Khám phá khác biệt.</span>
          </h1>
          <p className="mt-4 text-sm leading-7 text-slate-300 sm:text-base max-w-md">
            Xem sản phẩm thật qua video ngắn, đối chiếu giá minh bạch và nhận gợi ý mua sắm phù hợp nhu cầu.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="#products"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-900 shadow-lg transition hover:bg-indigo-50"
            >
              Khám phá sản phẩm
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </Link>
            <Link
              href="/video"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Xem Video Feed
            </Link>
            <Link
              href="/ai"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
            >
              Hỏi Trợ lý AI
            </Link>
          </div>
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -right-12 w-72 h-72 rounded-full bg-indigo-600/30 blur-3xl" />
      </div>

      {/* Right panel: Live product showcase grid when images are available + shortcuts */}
      <div className="grid gap-4 content-between">
        {previewProducts.length > 0 ? (
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Nổi bật từ gian hàng</p>
              <Link href="/san-pham" className="text-xs font-semibold text-indigo-600 hover:underline">Xem tất cả →</Link>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {previewProducts.map((p) => (
                <Link
                  key={p.id}
                  href={`/san-pham/${p.id}`}
                  className="group relative aspect-square rounded-2xl overflow-hidden border border-slate-100 bg-slate-50"
                >
                  <ProductThumbnail
                    src={p.thumbnail_url}
                    alt={p.name}
                    priority
                    className="w-full h-full"
                    imgClassName="group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-2.5">
                    <p className="text-[11px] font-semibold text-white line-clamp-1">{p.name}</p>
                    <p className="text-[11px] font-bold text-indigo-200">{formatVND(p.price_amount)}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <Link href="/video" className="group flex items-center justify-between rounded-3xl border border-slate-200 bg-white p-6 hover:border-indigo-300 hover:shadow-md transition">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Video 9:16</p>
                <h2 className="mt-1.5 text-xl font-black text-slate-900">Video Shopping</h2>
                <p className="mt-1 text-sm text-slate-500">Xem sản phẩm thực tế, chạm để mua nhanh</p>
              </div>
              <span className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </span>
            </Link>
            <Link href="/ai" className="group flex items-center justify-between rounded-3xl border border-slate-200 bg-white p-6 hover:border-indigo-300 hover:shadow-md transition">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-violet-600">Tư vấn mua sắm</p>
                <h2 className="mt-1.5 text-xl font-black text-slate-900">Trợ lý AI</h2>
                <p className="mt-1 text-sm text-slate-500">Hỏi theo nhu cầu &amp; ngân sách thực tế</p>
              </div>
              <span className="w-12 h-12 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 2l1.5 4.5L18 8l-4.5 1.5L12 14l-1.5-4.5L6 8l4.5-1.5L12 2z" />
                </svg>
              </span>
            </Link>
          </div>
        )}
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
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Xem ngay</p>
          <h2 id="video-preview-heading" className="mt-1 text-2xl font-black text-slate-900">Video Shopping</h2>
          <p className="mt-1 text-sm text-slate-500">Khám phá sản phẩm qua video ngắn từ gian hàng</p>
        </div>
        <Link href="/video" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition whitespace-nowrap">
          Xem tất cả →
        </Link>
      </div>

      {feed.error ? (
        <ErrorRetryCard message={feed.error} onRetry={feed.retry} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(feed.data?.items ?? []).map(video => (
            <Link
              key={video.id}
              href={`/video?v=${encodeURIComponent(video.id)}`}
              className="group relative overflow-hidden rounded-2xl bg-slate-900 aspect-video flex items-end hover:shadow-xl transition-all duration-200"
              aria-label={video.caption ?? 'Video Shopping'}
            >
              <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950">
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-14 h-14 rounded-full bg-white/15 backdrop-blur-sm flex items-center justify-center group-hover:bg-indigo-600 group-hover:scale-105 transition">
                    <svg className="w-6 h-6 text-white ml-1" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M8 5v14l11-7L8 5z" />
                    </svg>
                  </div>
                </div>
              </div>
              <div className="relative z-10 p-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent w-full">
                <p className="text-xs text-white/75">{formatRelativeTime(video.published_at)}</p>
                <p className="mt-1 text-sm font-semibold text-white line-clamp-2 leading-5">
                  {video.caption ?? 'Video giới thiệu sản phẩm'}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

// ---- Decision Tools Suite ----

function DecisionSuiteShowcase() {
  const features = [
    {
      href: '/video',
      badge: 'Video 9:16',
      title: 'Video Shopping Feed',
      desc: 'Lướt video dọc, mở danh sách sản phẩm gắn trực tiếp và thêm nhanh vào giỏ.',
      iconPath: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      accent: 'bg-indigo-50 text-indigo-600',
    },
    {
      href: '/so-sanh',
      badge: 'So sánh',
      title: 'So sánh 2–4 Sản phẩm',
      desc: 'Đối chiếu trực tiếp giá bán, tồn kho và thông số thực tế giữa các sản phẩm.',
      iconPath: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
      accent: 'bg-violet-50 text-violet-600',
    },
    {
      href: '/ngan-sach',
      badge: 'Ngân sách',
      title: 'Kiểm soát Ngân sách',
      desc: 'Đặt mức chi tiêu mục tiêu và lọc các sản phẩm phù hợp với giỏ hàng hiện tại.',
      iconPath: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      accent: 'bg-emerald-50 text-emerald-600',
    },
    {
      href: '/ai-lab',
      badge: 'Nghiên cứu',
      title: 'Phòng thí nghiệm AI',
      desc: 'Kết quả thực nghiệm đánh giá 4 mô hình gợi ý minh bạch theo chuẩn học thuật.',
      iconPath: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
      accent: 'bg-amber-50 text-amber-600',
    },
  ];

  return (
    <section aria-labelledby="suite-heading" className="scroll-mt-28">
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Công cụ hỗ trợ quyết định</p>
        <h2 id="suite-heading" className="mt-1 text-2xl font-black text-slate-900">
          Mua sắm minh bạch và chủ động ngân sách
        </h2>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <Link
            key={f.href}
            href={f.href}
            className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs hover:border-indigo-300 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className={`w-10 h-10 rounded-xl ${f.accent} flex items-center justify-center`}>
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d={f.iconPath} />
                  </svg>
                </div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wide">
                  {f.badge}
                </span>
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900 group-hover:text-indigo-600 transition">
                {f.title}
              </h3>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{f.desc}</p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center text-xs font-semibold text-indigo-600">
              <span>Mở công cụ</span>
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

// ============================================================
// HOME PAGE
// ============================================================

export default function HomePage() {
  const { profile } = useAuth();
  const ownerScope = profile?.id ?? 'guest';

  const [categoryId, setCategoryId] = useState('');
  const [sort, setSort] = useState<'popular' | 'price-asc' | 'price-desc'>('popular');
  const [extraPages, setExtraPages] = useState<{ basePath: string; items: ProductCard[]; nextCursor: string | null }>({
    basePath: '',
    items: [],
    nextCursor: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => {
      const state = readScopedLocalState(ownerScope);
      setWishlistIds(state.wishlistIds);
      setRecentIds(state.recentlyViewedIds);
    };
    sync();
    window.addEventListener(LOCAL_PREFS_EVENT, sync);
    return () => window.removeEventListener(LOCAL_PREFS_EVENT, sync);
  }, [ownerScope]);

  const categoryResult = useBusinessQuery<Page<Category>>('/categories');
  const categories = categoryResult.data?.items ?? [];
  const basePath = '/products' + (categoryId ? '?category_id=' + encodeURIComponent(categoryId) : '');
  const catalogue = useBusinessQuery<Page<ProductCard>>(basePath);

  const mergedProducts = useMemo(() => {
    const first = catalogue.data?.items ?? [];
    const extra = extraPages.basePath === basePath ? extraPages.items : [];
    return mergeUniqueById(first, extra);
  }, [catalogue.data, extraPages, basePath]);

  const activeNextCursor =
    extraPages.basePath === basePath
      ? extraPages.nextCursor
      : (catalogue.data?.next_cursor ?? null);

  const products = useMemo(() => {
    if (sort === 'price-asc') {
      return [...mergedProducts].sort((a, b) => Number(a.price_amount) - Number(b.price_amount));
    }
    if (sort === 'price-desc') {
      return [...mergedProducts].sort((a, b) => Number(b.price_amount) - Number(a.price_amount));
    }
    return mergedProducts;
  }, [mergedProducts, sort]);

  const recentlyViewedProducts = useMemo(() => {
    if (recentIds.length === 0 || mergedProducts.length === 0) return [];
    const byId = new Map(mergedProducts.map((p) => [p.id, p]));
    return recentIds.map((id) => byId.get(id)).filter((p): p is ProductCard => Boolean(p)).slice(0, 6);
  }, [recentIds, mergedProducts]);

  async function handleLoadMore() {
    if (!activeNextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const sep = basePath.includes('?') ? '&' : '?';
      const page = await requestBusiness<Page<ProductCard>>(
        `${basePath}${sep}cursor=${encodeURIComponent(activeNextCursor)}`
      );
      setExtraPages((prev) => ({
        basePath,
        items: mergeUniqueById(prev.basePath === basePath ? prev.items : [], page.items),
        nextCursor: page.next_cursor ?? null,
      }));
    } catch (cause) {
      setLoadMoreError(cause instanceof Error ? cause.message : 'Không thể tải thêm sản phẩm.');
    } finally {
      setLoadingMore(false);
    }
  }

  function handleToggleWishlist(productId: string) {
    const res = toggleWishlistItem(ownerScope, productId);
    setWishlistIds(res.ids);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <div className="mx-auto max-w-7xl space-y-12 px-4 py-7 lg:px-8">
          {/* Hero */}
          <Hero featuredProducts={mergedProducts} />

          {/* Categories */}
          <section aria-labelledby="categories-heading">
            <div className="mb-4 flex items-end justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Danh mục</p>
                <h2 id="categories-heading" className="mt-1 text-2xl font-black text-slate-900">Khám phá theo nhóm sản phẩm</h2>
              </div>
              {categoryResult.error && (
                <button type="button" onClick={categoryResult.retry} className="text-xs font-semibold text-indigo-600 hover:underline">
                  Tải lại danh mục
                </button>
              )}
            </div>
            <CategoryNav items={categories} selected={categoryId} onSelect={setCategoryId} />
          </section>

          {/* Products */}
          <section id="products" className="scroll-mt-28" aria-labelledby="products-heading">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Dành cho bạn</p>
                <h2 id="products-heading" className="mt-1 text-2xl font-black text-slate-900">Sản phẩm nổi bật</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Đang hiển thị {products.length} sản phẩm
                  {activeNextCursor ? ' (còn nữa)' : ''}
                  {categoryId ? ` trong "${categories.find(c => c.id === categoryId)?.name ?? ''}"` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="sort-select" className="sr-only">Sắp xếp</label>
                <select
                  id="sort-select"
                  value={sort}
                  onChange={e => setSort(e.target.value as typeof sort)}
                  className="min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition"
                >
                  <option value="popular">Mặc định</option>
                  <option value="price-asc">Giá thấp đến cao</option>
                  <option value="price-desc">Giá cao đến thấp</option>
                </select>
                <Link
                  href="/san-pham"
                  className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition whitespace-nowrap"
                >
                  Lọc nâng cao →
                </Link>
              </div>
            </div>

            {catalogue.loading ? (
              <ProductGridSkeleton count={8} />
            ) : catalogue.error ? (
              <ErrorRetryCard message={catalogue.error} onRetry={catalogue.retry} />
            ) : products.length === 0 ? (
              <div className="rounded-2xl bg-white py-16 text-center border border-slate-100">
                <p className="font-semibold text-slate-700">Không tìm thấy sản phẩm</p>
                <p className="mt-2 text-sm text-slate-500">Hãy thử danh mục khác hoặc xóa bộ lọc.</p>
                <button
                  type="button"
                  onClick={() => setCategoryId('')}
                  className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
                >
                  Xem tất cả
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {products.map(product => (
                    <ProductCardUI
                      key={product.id}
                      product={product}
                      categories={categories}
                      wishlisted={wishlistIds.includes(product.id)}
                      onToggleWishlist={handleToggleWishlist}
                    />
                  ))}
                </div>

                {loadMoreError && (
                  <p role="alert" className="mt-4 text-center text-sm text-red-600">{loadMoreError}</p>
                )}

                {activeNextCursor && (
                  <div className="mt-8 flex justify-center">
                    <button
                      type="button"
                      onClick={() => void handleLoadMore()}
                      disabled={loadingMore}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-indigo-200 bg-white px-6 py-2.5 text-sm font-bold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60 transition shadow-xs"
                    >
                      {loadingMore ? 'Đang tải thêm…' : 'Xem thêm sản phẩm'}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Recently Viewed (Account-scoped local device list) */}
          {recentlyViewedProducts.length > 0 && (
            <section aria-labelledby="recent-heading">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 id="recent-heading" className="text-lg font-black text-slate-900">Sản phẩm bạn vừa xem</h2>
                  <p className="text-xs text-slate-500">Lưu cục bộ trên thiết bị theo phiên tài khoản</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {recentlyViewedProducts.map((p) => (
                  <Link
                    key={p.id}
                    href={`/san-pham/${p.id}`}
                    className="group rounded-2xl border border-slate-100 bg-white overflow-hidden shadow-xs hover:shadow-md transition"
                  >
                    <ProductThumbnail src={p.thumbnail_url} alt={p.name} className="aspect-square w-full" />
                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-slate-800 line-clamp-1 group-hover:text-indigo-600">{p.name}</p>
                      <p className="text-xs font-bold text-indigo-700 mt-0.5">{formatVND(p.price_amount)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Video Preview */}
          <VideoPreview />

          {/* Decision Tools */}
          <DecisionSuiteShowcase />
        </div>
      </main>
      <Footer />
    </div>
  );
}
