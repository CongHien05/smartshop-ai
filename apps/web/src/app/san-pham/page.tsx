"use client";

import React, { useState, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { requestBusiness } from '@/lib/api/commerce';
import { matchesVietnameseQuery, mergeUniqueById, normalizeVietnamese } from '@/lib/catalog-helpers';
import type { ProductCard as CardData, Category, Page } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { Button, EmptyState } from '@/components/ui/index';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { ErrorRetryCard, ProductGridSkeleton } from '@/components/ui/PageState';

type SortKey = 'popular' | 'price-asc' | 'price-desc';

function CatalogContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const q = searchParams.get('q') ?? '';
  const categorySlug = searchParams.get('category_slug') ?? '';

  const [sort, setSort] = useState<SortKey>('popular');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [localMin, setLocalMin] = useState('');
  const [localMax, setLocalMax] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [extraPages, setExtraPages] = useState<{ basePath: string; items: CardData[]; nextCursor: string | null }>({
    basePath: '',
    items: [],
    nextCursor: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const categoryResult = useBusinessQuery<Page<Category>>('/categories');
  const categories = categoryResult.data?.items ?? [];
  const selectedCategory = categories.find(c => c.slug === categorySlug) ?? null;

  const filters = new URLSearchParams();
  if (q.trim()) filters.set('q', q.trim());
  if (selectedCategory) filters.set('category_id', selectedCategory.id);
  if (/^\d+$/.test(localMin)) filters.set('min_price', localMin);
  if (/^\d+$/.test(localMax)) filters.set('max_price', localMax);
  const qs = filters.toString();
  const basePath = categorySlug && !categoryResult.loading && !selectedCategory
    ? null
    : '/products' + (qs ? '?' + qs : '');

  const catalogue = useBusinessQuery<Page<CardData>>(
    categorySlug && categoryResult.loading ? null : basePath
  );

  // If API search with a diacritic-free Vietnamese query returned 0 results, inspect the first page
  // of non-q filtered results (explicitly bounded to that single API page — never fabricating global matches).
  const isAccentlessSearch = Boolean(
    q.trim() && normalizeVietnamese(q.trim()) === q.trim().toLowerCase()
  );
  const needsFallbackScan = Boolean(
    isAccentlessSearch &&
      !catalogue.loading &&
      !catalogue.error &&
      (catalogue.data?.items?.length ?? 0) === 0
  );
  const fallbackFilters = new URLSearchParams();
  if (selectedCategory) fallbackFilters.set('category_id', selectedCategory.id);
  if (/^\d+$/.test(localMin)) fallbackFilters.set('min_price', localMin);
  if (/^\d+$/.test(localMax)) fallbackFilters.set('max_price', localMax);
  const fallbackQs = fallbackFilters.toString();
  const fallbackScan = useBusinessQuery<Page<CardData>>(
    needsFallbackScan ? '/products' + (fallbackQs ? '?' + fallbackQs : '') : null
  );

  const mergedItems = useMemo(() => {
    const first = catalogue.data?.items ?? [];
    if (first.length > 0) {
      const extra = basePath && extraPages.basePath === basePath ? extraPages.items : [];
      return mergeUniqueById(first, extra);
    }
    if (needsFallbackScan && fallbackScan.data?.items) {
      return fallbackScan.data.items.filter((p) => matchesVietnameseQuery(p.name, q));
    }
    return [];
  }, [catalogue.data, extraPages, basePath, needsFallbackScan, fallbackScan.data, q]);

  const usedAccentlessPageFallback = Boolean(
    needsFallbackScan && (catalogue.data?.items?.length ?? 0) === 0 && mergedItems.length > 0
  );

  const activeNextCursor =
    !usedAccentlessPageFallback && basePath
      ? (extraPages.basePath === basePath ? extraPages.nextCursor : (catalogue.data?.next_cursor ?? null))
      : null;

  const products = useMemo(() => {
    let items = mergedItems;
    if (inStockOnly) { items = items.filter(p => p.in_stock); }
    if (sort === 'price-asc') items = [...items].sort((a, b) => Number(a.price_amount) - Number(b.price_amount));
    else if (sort === 'price-desc') items = [...items].sort((a, b) => Number(b.price_amount) - Number(a.price_amount));
    return items;
  }, [mergedItems, inStockOnly, sort]);

  function applyCategory(slug: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (slug) params.set('category_slug', slug); else params.delete('category_slug');
    const nextQs = params.toString();
    router.push(nextQs ? `/san-pham?${nextQs}` : '/san-pham');
  }

  function clearFilters() {
    setLocalMin('');
    setLocalMax('');
    setInStockOnly(false);
    setExtraPages({ basePath: '', items: [], nextCursor: null });
    router.push('/san-pham');
  }

  async function handleLoadMore() {
    if (!basePath || !activeNextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const sep = basePath.includes('?') ? '&' : '?';
      const nextPage = await requestBusiness<Page<CardData>>(
        `${basePath}${sep}cursor=${encodeURIComponent(activeNextCursor)}`
      );
      setExtraPages((prev) => ({
        basePath,
        items: mergeUniqueById(prev.basePath === basePath ? prev.items : [], nextPage.items),
        nextCursor: nextPage.next_cursor ?? null,
      }));
    } catch (cause) {
      setLoadMoreError(cause instanceof Error ? cause.message : 'Không thể tải thêm sản phẩm.');
    } finally {
      setLoadingMore(false);
    }
  }

  const hasFilters = !!q || !!categorySlug || !!localMin || !!localMax || inStockOnly;
  const isLoading = catalogue.loading || categoryResult.loading || (needsFallbackScan && fallbackScan.loading);
  const errorMsg = catalogue.error ?? categoryResult.error ?? (needsFallbackScan ? fallbackScan.error : undefined);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-slate-500">
          <Link href="/" className="hover:text-indigo-600 transition">Trang chủ</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-medium">Sản phẩm</span>
          {selectedCategory && <><span aria-hidden="true">/</span><span className="text-slate-900 font-medium">{selectedCategory.name}</span></>}
        </nav>

        <div className="flex gap-6">
          <aside className="hidden lg:block shrink-0 w-56 sticky top-24 self-start space-y-6" aria-label="Bộ lọc">
            <FilterPanel
              categories={categories}
              selectedSlug={categorySlug}
              onSelectCategory={applyCategory}
              localMin={localMin}
              localMax={localMax}
              setLocalMin={setLocalMin}
              setLocalMax={setLocalMax}
              inStockOnly={inStockOnly}
              setInStockOnly={setInStockOnly}
              onClear={clearFilters}
              hasFilters={hasFilters}
            />
          </aside>

          <div className="flex-1 min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-black text-slate-900">
                  {q ? `Kết quả: "${q}"` : selectedCategory ? selectedCategory.name : 'Tất cả sản phẩm'}
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  {products.length} sản phẩm{activeNextCursor ? ' (còn thêm trong danh mục)' : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="lg:hidden inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium hover:bg-slate-50 transition"
                  onClick={() => setSidebarOpen(true)}
                  aria-expanded={sidebarOpen}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h18M7 8h10M11 12h6" />
                  </svg>
                  Bộ lọc {hasFilters && <span className="w-2 h-2 rounded-full bg-indigo-500" />}
                </button>
                <select
                  value={sort}
                  onChange={e => setSort(e.target.value as SortKey)}
                  aria-label="Sắp xếp"
                  className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500 transition"
                >
                  <option value="popular">Mặc định</option>
                  <option value="price-asc">Giá thấp → cao</option>
                  <option value="price-desc">Giá cao → thấp</option>
                </select>
              </div>
            </div>

            {usedAccentlessPageFallback && (
              <div role="status" className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-800">
                Đang đối chiếu từ khóa không dấu <strong>&ldquo;{q}&rdquo;</strong> trong trang sản phẩm hiện tải. Để tìm toàn bộ kho hàng chính xác nhất, bạn có thể nhập tiếng Việt có dấu.
              </div>
            )}

            <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
              {[{ slug: '', name: 'Tất cả' }, ...categories].map(cat => (
                <button
                  key={cat.slug || 'all'}
                  type="button"
                  onClick={() => applyCategory(cat.slug)}
                  className={`shrink-0 min-h-9 flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                    categorySlug === cat.slug || (!categorySlug && !cat.slug)
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {errorMsg ? (
              <ErrorRetryCard
                message={errorMsg}
                onRetry={() => {
                  if (categoryResult.error) categoryResult.retry();
                  catalogue.retry();
                }}
              />
            ) : isLoading ? (
              <ProductGridSkeleton count={8} />
            ) : products.length === 0 ? (
              <EmptyState
                icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7 7 0 115.65 5.65a7 7 0 0111.0 11.0z" /></svg>}
                title="Không tìm thấy sản phẩm"
                description={
                  categorySlug && !selectedCategory
                    ? 'Danh mục này không tồn tại trong hệ thống hiện tại.'
                    : q
                    ? `Không có kết quả cho "${q}".`
                    : 'Không có sản phẩm phù hợp bộ lọc hiện tại.'
                }
                action={<Button onClick={clearFilters} size="sm">Xóa bộ lọc</Button>}
                className="bg-white rounded-2xl border border-slate-100"
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                  {products.map(p => <ProductCard key={p.id} product={p} categories={categories} />)}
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
          </div>
        </div>

        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Bộ lọc">
            <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
            <div className="absolute right-0 inset-y-0 w-72 bg-white shadow-xl p-6 overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-bold text-slate-900">Bộ lọc</h2>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                  aria-label="Đóng bộ lọc"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <FilterPanel
                categories={categories}
                selectedSlug={categorySlug}
                onSelectCategory={s => { applyCategory(s); setSidebarOpen(false); }}
                localMin={localMin}
                localMax={localMax}
                setLocalMin={setLocalMin}
                setLocalMax={setLocalMax}
                inStockOnly={inStockOnly}
                setInStockOnly={setInStockOnly}
                onClear={() => { clearFilters(); setSidebarOpen(false); }}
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

function FilterPanel({ categories, selectedSlug, onSelectCategory, localMin, localMax, setLocalMin, setLocalMax, inStockOnly, setInStockOnly, onClear, hasFilters }: {
  categories: Category[]; selectedSlug: string; onSelectCategory: (s: string) => void;
  localMin: string; localMax: string; setLocalMin: (v: string) => void; setLocalMax: (v: string) => void;
  inStockOnly: boolean; setInStockOnly: (v: boolean) => void; onClear: () => void; hasFilters: boolean;
}) {
  return (
    <div className="space-y-6">
      {hasFilters && (
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition flex items-center gap-1"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
          Xóa bộ lọc
        </button>
      )}
      <div>
        <h3 className="mb-3 text-sm font-bold text-slate-900">Danh mục</h3>
        <div className="space-y-1">
          {[{ id: '', name: 'Tất cả', slug: '' }, ...categories].map(cat => (
            <button
              key={cat.id || 'all'}
              type="button"
              onClick={() => onSelectCategory(cat.slug)}
              className={`w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition ${
                selectedSlug === cat.slug ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
              }`}
              aria-pressed={selectedSlug === cat.slug}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h3 className="mb-3 text-sm font-bold text-slate-900">Khoảng giá (₫)</h3>
        <div className="flex items-center gap-2">
          <input type="number" placeholder="Từ" value={localMin} onChange={e => setLocalMin(e.target.value)} aria-label="Giá tối thiểu" min={0} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
          <span className="text-slate-400 shrink-0">–</span>
          <input type="number" placeholder="Đến" value={localMax} onChange={e => setLocalMax(e.target.value)} aria-label="Giá tối đa" min={0} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
        </div>
      </div>
      <label className="flex items-center gap-3 cursor-pointer select-none">
        <button
          type="button"
          role="switch"
          aria-checked={inStockOnly}
          onClick={() => setInStockOnly(!inStockOnly)}
          className={`w-9 h-5 rounded-full transition-colors flex items-center ${inStockOnly ? 'bg-indigo-600' : 'bg-slate-200'}`}
        >
          <span className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${inStockOnly ? 'translate-x-4' : 'translate-x-0.5'}`} />
        </button>
        <span className="text-sm text-slate-700">Chỉ còn hàng</span>
      </label>
    </div>
  );
}

function ProductCard({ product, categories }: { product: CardData; categories: Category[] }) {
  const category = categories.find(c => c.id === product.category_id);
  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md flex flex-col">
      <Link href={`/san-pham/${product.id}`} aria-label={product.name} className="block relative aspect-square overflow-hidden bg-slate-50">
        <ProductThumbnail
          src={product.thumbnail_url}
          alt={product.name}
          className="w-full h-full"
          imgClassName="group-hover:scale-105 transition-transform duration-300"
          fallbackTextClassName="text-5xl"
        />
        {!product.in_stock && (
          <div className="absolute inset-0 bg-white/65 flex items-center justify-center">
            <span className="text-xs font-bold text-slate-600 bg-white px-2.5 py-1 rounded-full border border-slate-200">Hết hàng</span>
          </div>
        )}
      </Link>
      <div className="p-3.5 sm:p-4 flex flex-col flex-1">
        <p className="text-xs text-slate-400 truncate">{category?.name ?? 'Danh mục'}</p>
        <Link href={`/san-pham/${product.id}`}>
          <h2 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 leading-5 min-h-10 hover:text-indigo-700 transition">{product.name}</h2>
        </Link>
        <p className="mt-2 text-base font-black text-indigo-700">{formatVND(product.price_amount)}</p>
        <Link
          href={`/san-pham/${product.id}`}
          className={`mt-auto pt-3 block`}
        >
          <span
            className={`flex w-full min-h-10 items-center justify-center rounded-xl px-3 py-2 text-xs font-bold transition ${
              product.in_stock
                ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
            }`}
          >
            {product.in_stock ? 'Xem chi tiết' : 'Hết hàng · Xem thông tin'}
          </span>
        </Link>
      </div>
    </article>
  );
}
