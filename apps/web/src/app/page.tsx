'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ProductPhoto from '@/components/noel/ProductPhoto';
import {
  DEMO_MODE,
  MOCK_PRODUCT_CARDS,
  MOCK_CATEGORIES,
  MOCK_VIDEO_CARDS,
} from '@/lib/mocks';
import { formatVND, formatRelativeTime } from '@/lib/utils';
import { parseVndInteger } from '@/lib/commerce-store';
import { NOEL_HERO_BANNER_SRC } from '@/lib/noel/demo-media';
import { WEB_PULSE_DEMO_CLIPS } from '@/lib/pulse/pulse-media';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import { useToast } from '@/components/ui/Toast';

const BUDGET_CHIPS = [
  { id: 'all', label: 'Tất cả', maxVnd: null as number | null },
  { id: '300k', label: 'Đến 300k', maxVnd: 300_000 },
  { id: '500k', label: 'Đến 500k', maxVnd: 500_000 },
  { id: '1m', label: 'Đến 1 triệu', maxVnd: 1_000_000 },
] as const;

function ProductCardTile({ product }: { product: (typeof MOCK_PRODUCT_CARDS)[0] }) {
  const { addToCart } = useWebCommerce();
  const { isNoel, isWishlisted, toggleWishlist } = useWebNoel();
  const { success, warning } = useToast();
  const saved = isWishlisted(product.id);

  function handleQuickAdd() {
    if (!product.in_stock) return;
    const res = addToCart(product, 1);
    if (res.ok && res.addedQty > 0) {
      success(`Đã thêm "${product.name}" vào giỏ hàng`);
    } else {
      warning(
        res.reason === 'LIMIT_REACHED'
          ? 'Đã đạt giới hạn 10 sản phẩm/SKU trong giỏ.'
          : 'Không thể thêm sản phẩm vào giỏ.'
      );
    }
  }

  const [heartAnimated, setHeartAnimated] = useState(false);

  function handleHeartClick() {
    toggleWishlist(product.id, product.name);
    setHeartAnimated(true);
    setTimeout(() => setHeartAnimated(false), 240);
  }

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Sibling top-right wishlist button — never nested inside Link */}
      <button
        type="button"
        onClick={handleHeartClick}
        aria-label={saved ? `Bỏ lưu ${product.name}` : `Lưu ${product.name}`}
        aria-pressed={saved}
        className={`absolute top-2.5 right-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-full border transition active:scale-95 ${
          heartAnimated ? 'heart-pop' : ''
        } ${
          saved
            ? 'border-[var(--color-saved)]/25 bg-[var(--color-saved-bg)] text-[var(--color-saved)]'
            : 'border-black/5 bg-white/90 text-[var(--color-muted)] hover:text-[var(--color-saved)]'
        }`}
      >
        <svg
          className="w-4 h-4"
          fill={saved ? 'currentColor' : 'none'}
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
          />
        </svg>
      </button>

      <Link href={`/san-pham/${product.id}`} className="block relative" aria-label={product.name}>
        <ProductPhoto
          productId={product.id}
          productName={product.name}
          imageUrl={product.thumbnail_url}
          className="aspect-square w-full"
        />
        {!product.in_stock && (
          <div className="absolute inset-0 bg-white/65 flex items-center justify-center">
            <span className="text-xs font-semibold text-slate-600 bg-white px-2.5 py-1 rounded-full border border-slate-200">
              Hết hàng
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
        <Link href={`/san-pham/${product.id}`}>
          <h3 className="line-clamp-2 text-[14px] font-medium text-[var(--color-text)] leading-5 min-h-[40px] hover:text-[var(--color-primary)] transition">
            {product.name}
          </h3>
        </Link>

        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="text-[15px] font-bold text-[var(--color-primary)]">
            {formatVND(product.price_amount)}
          </p>
          <button
            type="button"
            disabled={!product.in_stock}
            onClick={handleQuickAdd}
            aria-label={`Thêm ${product.name} vào giỏ`}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
              product.in_stock
                ? isNoel
                  ? 'bg-[#093E33] text-white hover:bg-[#062C24]'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m7-7H5" />
            </svg>
          </button>
        </div>
      </div>
    </article>
  );
}

function EditorialHero({ isNoel, reducedMotion }: { isNoel: boolean; reducedMotion: boolean }) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  if (!isNoel) {
    return (
      <section aria-labelledby="hero-heading" className="relative overflow-hidden rounded-3xl bg-[#1E1B4B] p-8 sm:p-11 text-white">
        <div className="relative z-10 max-w-xl">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-indigo-200">
            ✦ SMARTSHOP AI
          </span>
          <h1 id="hero-heading" className="mt-4 font-display text-3xl sm:text-5xl leading-[1.15] font-normal">
            Mua sắm thông minh,
            <br />
            <span className="italic text-indigo-200">chọn đúng nhu cầu.</span>
          </h1>
          <p className="mt-4 text-sm sm:text-base text-indigo-100/90 leading-relaxed max-w-md">
            Khám phá sản phẩm qua video ngắn, đối chiếu thông số và chọn quà đúng ngân sách.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/qua-tang"
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-indigo-900 shadow-sm hover:bg-indigo-50 transition"
            >
              Tìm quà theo ngân sách
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/video"
              className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/15 transition"
            >
              Xem Video Shopping
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden rounded-[24px] bg-[#002017] text-[#FFFBF2] min-h-[280px] sm:min-h-[320px] flex items-center"
    >
      {/* Real Christmas visual anchored on the right (matching web.webp) */}
      {!heroImgFailed && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 w-full md:w-[66%] ${
            reducedMotion ? '' : 'noel-hero-sparkle'
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={NOEL_HERO_BANNER_SRC}
            alt=""
            onError={() => setHeroImgFailed(true)}
            className="h-full w-full object-cover object-center md:object-right opacity-90"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, #002017 0%, #002017 26%, rgba(0,32,23,0.72) 52%, rgba(0,32,23,0.12) 100%)',
            }}
          />
        </div>
      )}

      <div className="relative z-10 w-full px-7 py-9 sm:px-12 sm:py-12 max-w-xl">
        <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#EDCE93]">
          <span aria-hidden="true">✦</span> GIÁNG SINH
        </p>
        <h1
          id="hero-heading"
          className="mt-4 font-display text-[36px] sm:text-[50px] leading-[1.1] font-normal tracking-[-0.01em] text-[#FFFBF2]"
        >
          Quà đúng gu,
          <br />
          <span className="italic text-[#EDCE93]">trao đúng ý.</span>
        </h1>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            href="/qua-tang"
            className="inline-flex items-center gap-2 rounded-full bg-[#FFF6DF] px-6 py-3 text-sm font-bold text-[#093E33] shadow-sm transition hover:bg-white active:scale-[0.98]"
          >
            <span>Tìm quà ngay</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const {
    isNoel,
    effectiveReducedMotion,
    lastRemovedWishlistId,
    undoLastWishlistRemoval,
    recentlyViewedIds,
    clearRecentlyViewed,
  } = useWebNoel();

  const [budgetId, setBudgetId] = useState<(typeof BUDGET_CHIPS)[number]['id']>('all');
  const [categoryId, setCategoryId] = useState('');
  const [sort, setSort] = useState<'popular' | 'price-asc' | 'price-desc'>('popular');
  const [showFilters, setShowFilters] = useState(false);

  const selectedBudget = BUDGET_CHIPS.find((b) => b.id === budgetId) ?? BUDGET_CHIPS[0];

  const products = useMemo(() => {
    let items = [...MOCK_PRODUCT_CARDS];
    if (selectedBudget.maxVnd !== null) {
      items = items.filter((p) => parseVndInteger(p.price_amount) <= selectedBudget.maxVnd!);
    }
    if (categoryId) {
      items = items.filter((p) => p.category_id === categoryId);
    }
    if (sort === 'price-asc') {
      items.sort((a, b) => parseVndInteger(a.price_amount) - parseVndInteger(b.price_amount));
    } else if (sort === 'price-desc') {
      items.sort((a, b) => parseVndInteger(b.price_amount) - parseVndInteger(a.price_amount));
    }
    return items;
  }, [selectedBudget, categoryId, sort]);

  const shortcuts = [
    {
      href: '/video',
      mobileLabel: 'Khám phá',
      desktopLabel: 'Mua qua video',
      bgClass: 'bg-[#E7F1ED] text-[#093E33]',
      iconPath: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    },
    {
      href: '/qua-tang/hop-qua',
      mobileLabel: 'Hộp quà',
      desktopLabel: 'Ghép hộp quà',
      bgClass: 'bg-[#FBECEE] text-[#A52638]',
      iconPath: 'M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7',
    },
    {
      href: '/qua-tang/thiep',
      mobileLabel: 'Viết thiệp',
      desktopLabel: 'Viết thiệp',
      bgClass: 'bg-[#F4ECDA] text-[#8E6A29]',
      iconPath: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
    },
    {
      href: '/so-sanh',
      mobileLabel: 'So sánh',
      desktopLabel: 'So sánh quà',
      bgClass: 'bg-[#EFEEFA] text-[#5045AE]',
      iconPath: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
    },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <div className="mx-auto max-w-7xl space-y-9 px-4 py-6 sm:py-8 lg:px-8">
          {/* Undo wishlist toast strip */}
          {lastRemovedWishlistId && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm shadow-xs">
              <span className="text-[var(--color-text)]">Đã bỏ sản phẩm khỏi danh sách đã lưu.</span>
              <button
                type="button"
                onClick={undoLastWishlistRemoval}
                className="font-bold text-[var(--color-primary)] hover:underline"
              >
                Hoàn tác
              </button>
            </div>
          )}

          {/* Editorial Hero (Single visual focus matching web.webp) */}
          <EditorialHero isNoel={isNoel} reducedMotion={effectiveReducedMotion} />

          {/* 4 Editorial Shortcuts: 4 clean circular tiles on phones (like mobile.webp), 4 horizontal pills on tablet/desktop (like web.webp) */}
          <nav aria-label="Lối tắt mua sắm">
            <div className="grid grid-cols-4 gap-2 sm:hidden">
              {shortcuts.map((sc) => (
                <Link
                  key={sc.href}
                  href={sc.href}
                  className="flex flex-col items-center gap-2 py-1 text-center"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-12 w-12 items-center justify-center rounded-full ${sc.bgClass}`}
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      <path strokeLinecap="round" strokeLinejoin="round" d={sc.iconPath} />
                    </svg>
                  </span>
                  <span className="text-[12px] font-semibold text-[var(--color-text)] whitespace-nowrap">
                    {sc.mobileLabel}
                  </span>
                </Link>
              ))}
            </div>

            <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {shortcuts.map((sc) => (
                <Link
                  key={sc.href}
                  href={sc.href}
                  className="group flex items-center justify-between rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3.5 text-sm font-semibold text-[var(--color-text)] shadow-2xs transition hover:border-[var(--color-primary)]/40 hover:shadow-sm"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${sc.bgClass}`}
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9}>
                        <path strokeLinecap="round" strokeLinejoin="round" d={sc.iconPath} />
                      </svg>
                    </span>
                    <span className="truncate">{sc.desktopLabel}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="text-[var(--color-muted)] transition-transform group-hover:translate-x-0.5"
                  >
                    →
                  </span>
                </Link>
              ))}
            </div>
          </nav>

          {/* Gift Suggestions & Product Grid (matching web.webp layout) */}
          <section id="products" className="scroll-mt-24" aria-labelledby="products-heading">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 sm:gap-5">
                <h2
                  id="products-heading"
                  className="font-display text-2xl sm:text-[26px] font-normal text-[var(--color-text)]"
                >
                  {isNoel ? 'Gợi ý quà tặng' : 'Sản phẩm nổi bật'}
                </h2>
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc theo ngân sách">
                  {BUDGET_CHIPS.map((chip) => {
                    const active = budgetId === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setBudgetId(chip.id)}
                        aria-pressed={active}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'bg-[var(--color-primary)] text-white'
                            : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)]/40'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  aria-expanded={showFilters}
                  className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:border-[var(--color-primary)]/40 transition"
                >
                  {showFilters ? 'Ẩn lọc nâng cao' : 'Danh mục & Sắp xếp'}
                </button>
                <Link
                  href="/san-pham"
                  className="text-sm font-semibold text-[var(--color-primary)] hover:underline whitespace-nowrap"
                >
                  Xem tất cả →
                </Link>
              </div>
            </div>

            {showFilters && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryId('')}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      categoryId === ''
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--color-surface-tint)] text-[var(--color-text-secondary)]'
                    }`}
                  >
                    Tất cả danh mục
                  </button>
                  {MOCK_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        categoryId === cat.id
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[var(--color-surface-tint)] text-[var(--color-text-secondary)] hover:bg-black/5'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Sắp xếp sản phẩm"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text)] outline-none"
                >
                  <option value="popular">Phổ biến nhất</option>
                  <option value="price-asc">Giá thấp đến cao</option>
                  <option value="price-desc">Giá cao đến thấp</option>
                </select>
              </div>
            )}

            {products.length === 0 ? (
              <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] py-14 text-center">
                <p className="font-semibold text-[var(--color-text)]">
                  Chưa có sản phẩm phù hợp mức lọc này.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setBudgetId('all');
                    setCategoryId('');
                  }}
                  className="mt-4 rounded-full bg-[var(--color-primary)] px-5 py-2 text-xs font-semibold text-white"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {products.map((product) => (
                  <ProductCardTile key={product.id} product={product} />
                ))}
              </div>
            )}

            {DEMO_MODE && (
              <p className="mt-4 text-xs text-[var(--color-muted)]">
                Sản phẩm Demo · Ảnh minh họa · Dữ liệu mô phỏng cho trải nghiệm giao diện.
              </p>
            )}
          </section>

          {/* Recently Viewed Section (max 10, unique, clearable, scoped by mode + account) */}
          {recentlyViewedIds.length > 0 && (() => {
            const recentList = recentlyViewedIds
              .map((rid) => MOCK_PRODUCT_CARDS.find((p) => p.id === rid))
              .filter((p): p is (typeof MOCK_PRODUCT_CARDS)[number] => Boolean(p));
            if (recentList.length === 0) return null;
            return (
              <section aria-labelledby="recent-heading" className="pt-1">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2
                      id="recent-heading"
                      className="font-display text-2xl font-normal text-[var(--color-text)]"
                    >
                      Sản phẩm vừa xem ({recentList.length})
                    </h2>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      Lưu cục bộ tối đa 10 sản phẩm theo tài khoản hiện tại.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearRecentlyViewed}
                    className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-muted)] hover:text-red-600 transition"
                  >
                    Xóa lịch sử
                  </button>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {recentList.map((item) => (
                    <Link
                      key={item.id}
                      href={`/san-pham/${item.id}`}
                      className="group flex items-center gap-3 shrink-0 w-64 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-2xs hover:border-[var(--color-primary)]/40 transition"
                    >
                      <ProductPhoto
                        productId={item.id}
                        productName={item.name}
                        imageUrl={item.thumbnail_url}
                        className="w-14 h-14 rounded-xl shrink-0"
                        imgClassName="p-1.5"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--color-text)] line-clamp-2 group-hover:text-[var(--color-primary)]">
                          {item.name}
                        </p>
                        <p className="mt-1 text-xs font-bold text-[var(--color-primary)]">
                          {formatVND(item.price_amount)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })()}

          {/* Video Shopping Strip — 9:16 3D Pulse Showcase in Demo Mode */}
          <section aria-labelledby="video-preview-heading" className="pt-2">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2
                  id="video-preview-heading"
                  className="font-display text-2xl font-normal text-[var(--color-text)]"
                >
                  Xem nhanh qua Video Shopping
                </h2>
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  Trải nghiệm vuốt dọc 9:16, ghim khoảnh khắc và mở thông số sản phẩm ngay trên video.
                </p>
              </div>
              <Link
                href="/video"
                className="text-sm font-semibold text-[var(--color-primary)] hover:underline whitespace-nowrap"
              >
                Mở Video Feed →
              </Link>
            </div>

            {DEMO_MODE ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {WEB_PULSE_DEMO_CLIPS.map((clip) => (
                  <Link
                    key={clip.id}
                    href={`/video?v=${encodeURIComponent(clip.id)}`}
                    className="group relative overflow-hidden rounded-3xl bg-[#08090D] aspect-[9/14] sm:aspect-[4/5] flex items-end border border-white/10 shadow-md hover:shadow-xl transition"
                    aria-label={`${clip.hook} — ${clip.shortTitle}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={clip.posterUrl}
                      alt={clip.alt}
                      className="absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#08090D]/92 via-[#08090D]/25 to-black/25" />

                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
                      <span className="px-2.5 py-1 rounded-full bg-[#08090D]/70 backdrop-blur-md border border-white/15 text-[10.5px] font-bold text-[#D1FF51]">
                        00:08 · 3D Demo
                      </span>
                      <span className="w-9 h-9 rounded-full bg-[#D1FF51] text-[#101409] flex items-center justify-center shadow group-hover:scale-105 transition">
                        <svg className="w-4 h-4 ml-0.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M8 5v14l11-7L8 5z" />
                        </svg>
                      </span>
                    </div>

                    <div className="relative z-10 w-full p-4">
                      <p className="text-[11px] font-bold text-[#D1FF51]">{clip.shortTitle}</p>
                      <p className="mt-0.5 text-base font-extrabold text-white leading-snug">
                        {clip.hook}
                      </p>
                      <p className="mt-1 text-[11px] text-white/75">{clip.track}</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {MOCK_VIDEO_CARDS.slice(0, 3).map((video) => (
                  <Link
                    key={video.id}
                    href={`/video/${video.id}`}
                    className="group relative overflow-hidden rounded-2xl bg-[#0B1F19] aspect-video flex items-end border border-[var(--color-border)] hover:shadow-lg transition"
                    aria-label={video.caption ?? 'Video Shopping'}
                  >
                    <div className="absolute inset-0 bg-gradient-to-br from-[#093E33]/80 via-[#002017] to-slate-900 flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-white/15 backdrop-blur flex items-center justify-center group-hover:scale-105 group-hover:bg-white/25 transition">
                        <svg className="w-5 h-5 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M8 5v14l11-7L8 5z" />
                        </svg>
                      </div>
                    </div>
                    <div className="relative z-10 w-full p-4 bg-gradient-to-t from-black/80 via-black/35 to-transparent">
                      <p className="text-[11px] text-white/75">{formatRelativeTime(video.published_at)}</p>
                      <p className="mt-0.5 text-sm font-semibold text-white line-clamp-2">
                        {video.caption}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Compact Smart Decision & AI Tools */}
          <section
            aria-labelledby="tools-heading"
            className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5045AE]">
                  ✦ TRỢ LÝ QUYẾT ĐỊNH SMARTSHOP AI
                </p>
                <h2 id="tools-heading" className="mt-1 font-display text-2xl font-normal text-[var(--color-text)]">
                  Mua sắm minh bạch, đúng ngân sách
                </h2>
              </div>
              <Link
                href="/ai"
                className="inline-flex items-center gap-2 rounded-full bg-[#5045AE] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition"
              >
                ✦ Hỏi trợ lý AI →
              </Link>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  href: '/so-sanh',
                  title: 'Smart Compare',
                  desc: 'Đối chiếu 2–4 sản phẩm theo thông số & mức chênh lệch ngân sách.',
                },
                {
                  href: '/ngan-sach',
                  title: 'Budget Guardian',
                  desc: 'Đặt ngưỡng chi tiêu và theo dõi tổng giỏ hàng theo từng cửa hàng.',
                },
                {
                  href: '/intent-pilot',
                  title: 'IntentPilot',
                  desc: 'Lập kế hoạch chọn quà & sản phẩm trọn bộ theo mục tiêu.',
                },
                {
                  href: '/ai-lab',
                  title: 'AI Evaluation Lab',
                  desc: 'Minh bạch trọng số xếp hạng và kiểm định chất lượng gợi ý.',
                },
              ].map((tool) => (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className="group rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 transition hover:border-[var(--color-primary)]/40"
                >
                  <p className="text-sm font-bold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition">
                    {tool.title} →
                  </p>
                  <p className="mt-1.5 text-xs text-[var(--color-muted)] leading-relaxed">
                    {tool.desc}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
