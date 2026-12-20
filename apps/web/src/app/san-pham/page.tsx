"use client";

import React, { useState, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_PRODUCTS, MOCK_CATEGORIES, CATEGORY_ICONS } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import {
  filterAndRankWebProducts,
  type WebSortOption,
} from '@/lib/search-filter';
import { Button, EmptyState } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import ProductPhoto from '@/components/noel/ProductPhoto';

function CatalogContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const q = searchParams.get('q') ?? '';
  const categorySlug = searchParams.get('category_slug') ?? '';
  const minParam = searchParams.get('min_price') ?? '';
  const maxParam = searchParams.get('max_price') ?? '';
  const inStockOnly = searchParams.get('in_stock') === '1';
  const rawSort = searchParams.get('sort') ?? 'default';
  const sort: WebSortOption =
    rawSort === 'price-asc' || rawSort === 'price-desc' ? rawSort : 'default';

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const selectedCategory = MOCK_CATEGORIES.find((c) => c.slug === categorySlug) ?? null;

  function updateParams(patch: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, val] of Object.entries(patch)) {
      if (val && val.trim().length > 0) params.set(key, val.trim());
      else params.delete(key);
    }
    const qs = params.toString();
    router.replace(qs ? `/san-pham?${qs}` : '/san-pham', { scroll: false });
  }

  const filterResult = useMemo(
    () =>
      filterAndRankWebProducts(MOCK_PRODUCTS, {
        query: q,
        categoryId: selectedCategory?.id ?? null,
        minPriceRaw: minParam,
        maxPriceRaw: maxParam,
        inStockOnly,
        sortBy: sort,
      }),
    [q, selectedCategory, minParam, maxParam, inStockOnly, sort]
  );

  const products = filterResult.items;
  const priceError = filterResult.priceValidation.errorMessage;

  function clearFilters() {
    router.replace('/san-pham', { scroll: false });
  }

  const activeChips: Array<{ id: string; label: string; onRemove: () => void }> = [];
  if (q) {
    activeChips.push({
      id: 'q',
      label: `Từ khóa: "${q}"`,
      onRemove: () => updateParams({ q: null }),
    });
  }
  if (selectedCategory) {
    activeChips.push({
      id: 'cat',
      label: `Danh mục: ${selectedCategory.name}`,
      onRemove: () => updateParams({ category_slug: null }),
    });
  }
  if (minParam || maxParam) {
    activeChips.push({
      id: 'price',
      label: `Giá: ${minParam ? formatVND(minParam) : '0 ₫'} – ${maxParam ? formatVND(maxParam) : '∞'}`,
      onRemove: () => updateParams({ min_price: null, max_price: null }),
    });
  }
  if (inStockOnly) {
    activeChips.push({
      id: 'stock',
      label: 'Chỉ còn hàng',
      onRemove: () => updateParams({ in_stock: null }),
    });
  }

  const hasFilters = activeChips.length > 0;

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-slate-500">
          <Link href="/" className="hover:text-indigo-600 transition">Trang chủ</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-medium">Sản phẩm</span>
          {selectedCategory && (
            <>
              <span aria-hidden="true">/</span>
              <span className="text-slate-900 font-medium">{selectedCategory.name}</span>
            </>
          )}
        </nav>

        <div className="flex gap-6">
          <aside className="hidden lg:block shrink-0 w-56 sticky top-24 self-start space-y-6" aria-label="Bộ lọc">
            <FilterPanel
              selectedSlug={categorySlug}
              onSelectCategory={(slug) => updateParams({ category_slug: slug || null })}
              localMin={minParam}
              localMax={maxParam}
              setLocalMin={(val) => updateParams({ min_price: val || null })}
              setLocalMax={(val) => updateParams({ max_price: val || null })}
              priceError={priceError}
              inStockOnly={inStockOnly}
              setInStockOnly={(v) => updateParams({ in_stock: v ? '1' : null })}
              onClear={clearFilters}
              hasFilters={hasFilters}
            />
          </aside>

          <div className="flex-1 min-w-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-black text-slate-900">
                  {q ? `Kết quả: "${q}"` : selectedCategory ? selectedCategory.name : 'Tất cả sản phẩm'}
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  {products.length} sản phẩm · Hỗ trợ tìm tiếng Việt có/không dấu
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="lg:hidden inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium hover:bg-slate-50 transition"
                  onClick={() => setSidebarOpen(true)}
                  aria-expanded={sidebarOpen}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M3 4h18M7 8h10M11 12h6" /></svg>
                  Bộ lọc {hasFilters && <span className="w-2 h-2 rounded-full bg-indigo-500" />}
                </button>
                <select
                  value={sort}
                  onChange={(e) =>
                    updateParams({ sort: e.target.value === 'default' ? null : e.target.value })
                  }
                  aria-label="Sắp xếp"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500 transition"
                >
                  <option value="default">Mặc định (Liên quan)</option>
                  <option value="price-asc">Giá thấp → cao</option>
                  <option value="price-desc">Giá cao → thấp</option>
                </select>
              </div>
            </div>

            {/* Category pills */}
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              {[{ slug: '', name: 'Tất cả' }, ...MOCK_CATEGORIES].map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => updateParams({ category_slug: cat.slug || null })}
                  className={`shrink-0 flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                    categorySlug === cat.slug || (!categorySlug && !cat.slug)
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {cat.slug && <span aria-hidden="true">{CATEGORY_ICONS[cat.slug]}</span>}
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Active filter chips */}
            {activeChips.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {activeChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
                  >
                    <span>{chip.label}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-semibold text-rose-600 hover:underline px-2 py-1"
                >
                  Xóa tất cả
                </button>
              </div>
            )}

            {priceError && (
              <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700">
                {priceError}
              </div>
            )}

            {products.length === 0 ? (
              <EmptyState
                icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7 7 0 115.65 5.65a7 7 0 0111.0 11.0z" /></svg>}
                title="Không tìm thấy sản phẩm"
                description={q ? `Không có kết quả cho "${q}" với bộ lọc hiện tại.` : 'Không có sản phẩm phù hợp bộ lọc hiện tại.'}
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button onClick={clearFilters} size="sm">Xóa bộ lọc</Button>
                    <Link
                      href="/ai"
                      className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
                    >
                      Hỏi Trợ lý AI →
                    </Link>
                  </div>
                }
                className="bg-white rounded-2xl border border-slate-100"
              />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                {products.map((p) => (
                  <ProductCardTile key={p.id} product={p} />
                ))}
              </div>
            )}
          </div>
        </div>

        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Bộ lọc">
            <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
            <div className="absolute right-0 inset-y-0 w-72 bg-white shadow-xl p-6 overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-bold text-slate-900">Bộ lọc</h2>
                <button type="button" onClick={() => setSidebarOpen(false)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Đóng">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
              <FilterPanel
                selectedSlug={categorySlug}
                onSelectCategory={(s) => {
                  updateParams({ category_slug: s || null });
                  setSidebarOpen(false);
                }}
                localMin={minParam}
                localMax={maxParam}
                setLocalMin={(val) => updateParams({ min_price: val || null })}
                setLocalMax={(val) => updateParams({ max_price: val || null })}
                priceError={priceError}
                inStockOnly={inStockOnly}
                setInStockOnly={(v) => updateParams({ in_stock: v ? '1' : null })}
                onClear={() => {
                  clearFilters();
                  setSidebarOpen(false);
                }}
                hasFilters={hasFilters}
              />
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <CatalogContent />
    </Suspense>
  );
}

function FilterPanel({
  selectedSlug,
  onSelectCategory,
  localMin,
  localMax,
  setLocalMin,
  setLocalMax,
  priceError,
  inStockOnly,
  setInStockOnly,
  onClear,
  hasFilters,
}: {
  selectedSlug: string;
  onSelectCategory: (s: string) => void;
  localMin: string;
  localMax: string;
  setLocalMin: (v: string) => void;
  setLocalMax: (v: string) => void;
  priceError: string | null;
  inStockOnly: boolean;
  setInStockOnly: (v: boolean) => void;
  onClear: () => void;
  hasFilters: boolean;
}) {
  return (
    <div className="space-y-6">
      {hasFilters && (
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition flex items-center gap-1"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
          Xóa bộ lọc
        </button>
      )}
      <div>
        <h3 className="mb-3 text-sm font-bold text-slate-900">Danh mục</h3>
        <div className="space-y-1">
          {[{ id: '', name: 'Tất cả', slug: '' }, ...MOCK_CATEGORIES].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.slug)}
              className={`w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition ${
                selectedSlug === cat.slug
                  ? 'bg-indigo-50 text-indigo-700 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
              aria-pressed={selectedSlug === cat.slug}
            >
              {cat.slug && <span aria-hidden="true" className="text-base">{CATEGORY_ICONS[cat.slug]}</span>}
              {cat.name}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h3 className="mb-3 text-sm font-bold text-slate-900">Khoảng giá (₫)</h3>
        <div className="flex items-center gap-2">
          <input
            type="number"
            placeholder="Từ"
            value={localMin}
            onChange={(e) => setLocalMin(e.target.value)}
            aria-label="Giá tối thiểu"
            min={0}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
          <span className="text-slate-400 shrink-0">–</span>
          <input
            type="number"
            placeholder="Đến"
            value={localMax}
            onChange={(e) => setLocalMax(e.target.value)}
            aria-label="Giá tối đa"
            min={0}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        {priceError && <p className="mt-1.5 text-[11px] font-medium text-rose-600">{priceError}</p>}
      </div>
      <div className="flex items-center gap-3 select-none">
        <button
          type="button"
          role="switch"
          aria-checked={inStockOnly}
          aria-label="Chỉ hiện sản phẩm còn hàng"
          onClick={() => setInStockOnly(!inStockOnly)}
          className={`w-9 h-5 rounded-full transition-colors flex items-center ${
            inStockOnly ? 'bg-indigo-600' : 'bg-slate-200'
          }`}
        >
          <span
            className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
              inStockOnly ? 'translate-x-4' : 'translate-x-0.5'
            }`}
          />
        </button>
        <span className="text-sm text-slate-700">Chỉ còn hàng</span>
      </div>
    </div>
  );
}

function ProductCardTile({ product }: { product: (typeof MOCK_PRODUCTS)[0] }) {
  const category = MOCK_CATEGORIES.find((c) => c.id === product.category_id);
  const { addToCart } = useWebCommerce();
  const { isWishlisted, toggleWishlist } = useWebNoel();
  const { success, warning } = useToast();
  const saved = isWishlisted(product.id);

  function handleQuickAdd() {
    const res = addToCart(product, 1);
    if (res.ok) {
      success(`Đã thêm "${product.name}" vào giỏ hàng`);
    } else if (res.reason === 'LIMIT_REACHED') {
      warning(`"${product.name}" đã đạt giới hạn tối đa 10 sản phẩm trong giỏ.`);
    }
  }

  return (
    <article className="group relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md flex flex-col">
      <button
        type="button"
        onClick={() => toggleWishlist(product.id, product.name)}
        aria-label={saved ? `Bỏ lưu ${product.name}` : `Lưu ${product.name}`}
        aria-pressed={saved}
        className={`absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border transition ${
          saved
            ? 'border-[var(--color-saved)]/30 bg-[var(--color-saved-bg)] text-[var(--color-saved)]'
            : 'border-black/5 bg-white/90 text-[var(--color-muted)] hover:text-[var(--color-saved)]'
        }`}
      >
        <svg className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
        </svg>
      </button>

      <Link href={`/san-pham/${product.id}`} aria-label={product.name} className="relative block">
        <ProductPhoto
          productId={product.id}
          productName={product.name}
          imageUrl={product.thumbnail_url}
          className="aspect-square w-full"
        />
        {!product.in_stock && (
          <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
            <span className="text-xs font-bold text-slate-500 bg-white px-2 py-1 rounded-full border">Hết hàng</span>
          </div>
        )}
      </Link>
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col">
        <p className="text-xs text-[var(--color-muted)]">{category?.name}</p>
        <Link href={`/san-pham/${product.id}`}>
          <h2 className="mt-1 line-clamp-2 text-sm font-semibold text-[var(--color-text)] leading-5 min-h-10 hover:text-[var(--color-primary)] transition">
            {product.name}
          </h2>
        </Link>
        <p className="mt-2 text-base font-black text-[var(--color-primary)]">{formatVND(product.price_amount)}</p>
        <div className="mt-auto pt-3 flex gap-1.5">
          <Link
            href={`/san-pham/${product.id}`}
            className="flex-1 flex items-center justify-center rounded-xl border border-[var(--color-border)] px-2.5 py-2 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-tint)] transition"
          >
            Chi tiết
          </Link>
          <button
            type="button"
            disabled={!product.in_stock}
            onClick={handleQuickAdd}
            className="flex-1 flex items-center justify-center rounded-xl bg-[var(--color-primary)] px-2.5 py-2 text-xs font-bold text-white hover:opacity-95 disabled:bg-slate-100 disabled:text-slate-400 transition"
          >
            {product.in_stock ? '+ Giỏ' : 'Hết hàng'}
          </button>
        </div>
      </div>
    </article>
  );
}
