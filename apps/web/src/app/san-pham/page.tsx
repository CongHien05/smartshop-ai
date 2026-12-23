"use client";

import { displayCatalogLabel } from '../../../../shared/defense-catalog';
import React, { useState, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { CATEGORY_ICONS } from '@/lib/mocks';
import type { ProductCard as CardData, Category, Page } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { Button, EmptyState } from '@/components/ui/index';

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

  const categoryResult = useBusinessQuery<Page<Category>>('/categories');
  const categories = categoryResult.data?.items ?? [];
  const selectedCategory = categories.find(c => c.slug === categorySlug) ?? null;

  const filters = new URLSearchParams();
  if (q.trim()) filters.set('q', q.trim());
  if (selectedCategory) filters.set('category_id', selectedCategory.id);
  if (/^\d+$/.test(localMin)) filters.set('min_price', localMin);
  if (/^\d+$/.test(localMax)) filters.set('max_price', localMax);
  const catalogue = useBusinessQuery<Page<CardData>>(categorySlug && !selectedCategory ? null : '/products?' + filters);
  const products = useMemo(() => {
    let items = catalogue.data?.items ?? [];
    if (inStockOnly) { items = items.filter(p => p.in_stock); }
    if (sort === 'price-asc') items = [...items].sort((a, b) => Number(Number(a.price_amount) - Number(b.price_amount)));
    else if (sort === 'price-desc') items = [...items].sort((a, b) => Number(Number(b.price_amount) - Number(a.price_amount)));
    return items;
  }, [catalogue.data, inStockOnly, sort]);

  function applyCategory(slug: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (slug) params.set('category_slug', slug); else params.delete('category_slug');
    router.push(`/san-pham?${params.toString()}`);
  }

  function clearFilters() {
    setLocalMin(''); setLocalMax(''); setInStockOnly(false);
    router.push('/san-pham');
  }

  const hasFilters = !!q || !!categorySlug || !!localMin || !!localMax || inStockOnly;

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-slate-500">
          <Link href="/" className="hover:text-indigo-600 transition">Trang chủ</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-medium">Sản phẩm</span>
          {selectedCategory && <><span aria-hidden="true">/</span><span className="text-slate-900 font-medium">{displayCatalogLabel(selectedCategory.name)}</span></>}
        </nav>

        <div className="flex gap-6">
          <aside className="hidden lg:block shrink-0 w-56 sticky top-24 self-start space-y-6" aria-label="Bộ lọc">
            <FilterPanel categories={categories}
              selectedSlug={categorySlug} onSelectCategory={applyCategory}
              localMin={localMin} localMax={localMax} setLocalMin={setLocalMin} setLocalMax={setLocalMax}
              inStockOnly={inStockOnly} setInStockOnly={setInStockOnly}
              onClear={clearFilters} hasFilters={hasFilters}
            />
          </aside>

          <div className="flex-1 min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-black text-slate-900">{q ? `Kết quả: "${q}"` : selectedCategory ? displayCatalogLabel(selectedCategory.name) : 'Tất cả sản phẩm'}</h1>
                <p className="mt-1 text-sm text-slate-500">{products.length} sản phẩm</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="lg:hidden inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium hover:bg-slate-50 transition"
                  onClick={() => setSidebarOpen(true)} aria-expanded={sidebarOpen}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M3 4h18M7 8h10M11 12h6" /></svg>
                  Bộ lọc {hasFilters && <span className="w-2 h-2 rounded-full bg-indigo-500" />}
                </button>
                <select value={sort} onChange={e => setSort(e.target.value as SortKey)} aria-label="Sắp xếp"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500 transition">
                  <option value="popular">Phổ biến nhất</option>
                  <option value="price-asc">Giá thấp → cao</option>
                  <option value="price-desc">Giá cao → thấp</option>
                </select>
              </div>
            </div>

            <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
              {[{ slug: '', name: 'Tất cả' }, ...categories].map(cat => (
                <button key={cat.slug} onClick={() => applyCategory(cat.slug)}
                  className={`shrink-0 flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${categorySlug === cat.slug || (!categorySlug && !cat.slug) ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
                  {cat.slug && <span aria-hidden="true">{CATEGORY_ICONS[cat.slug]}</span>}
                  {displayCatalogLabel(cat.name)}
                </button>
              ))}
            </div>

            {(catalogue.error || catalogue.loading || categoryResult.error || categoryResult.loading) ? <p role={catalogue.error || categoryResult.error ? 'alert' : 'status'}>{catalogue.error ?? categoryResult.error ?? 'Đang tải sản phẩm…'}</p> : products.length === 0 ? (
              <EmptyState
                icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7 7 0 115.65 5.65a7 7 0 0111.0 11.0z" /></svg>}
                title="Không tìm thấy sản phẩm"
                description={q ? `Không có kết quả cho "${q}".` : 'Không có sản phẩm phù hợp bộ lọc hiện tại.'}
                action={<Button onClick={clearFilters} size="sm">Xóa bộ lọc</Button>}
                className="bg-white rounded-2xl border border-slate-100"
              />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                {products.map(p => <ProductCard key={p.id} product={p} categories={categories} />)}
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
                <button onClick={() => setSidebarOpen(false)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Đóng">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
              <FilterPanel categories={categories}
                selectedSlug={categorySlug} onSelectCategory={s => { applyCategory(s); setSidebarOpen(false); }}
                localMin={localMin} localMax={localMax} setLocalMin={setLocalMin} setLocalMax={setLocalMax}
                inStockOnly={inStockOnly} setInStockOnly={setInStockOnly}
                onClear={() => { clearFilters(); setSidebarOpen(false); }} hasFilters={hasFilters}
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
      {hasFilters && <button onClick={onClear} className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition flex items-center gap-1"><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>Xóa bộ lọc</button>}
      <div>
        <h3 className="mb-3 text-sm font-bold text-slate-900">Danh mục</h3>
        <div className="space-y-1">
          {[{ id: '', name: 'Tất cả', slug: '' }, ...categories].map(cat => (
            <button key={cat.id} onClick={() => onSelectCategory(cat.slug)}
              className={`w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition ${selectedSlug === cat.slug ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'}`}
              aria-pressed={selectedSlug === cat.slug}>
              {cat.slug && <span aria-hidden="true" className="text-base">{CATEGORY_ICONS[cat.slug]}</span>}
              {displayCatalogLabel(cat.name)}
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
        <button role="switch" aria-checked={inStockOnly} onClick={() => setInStockOnly(!inStockOnly)}
          className={`w-9 h-5 rounded-full transition-colors flex items-center ${inStockOnly ? 'bg-indigo-600' : 'bg-slate-200'}`}>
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
    <article className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg">
      <Link href={`/san-pham/${product.id}`} aria-label={product.name}>
        <div className="relative flex aspect-square items-center justify-center bg-gradient-to-br from-indigo-50 to-slate-100 overflow-hidden">
          <ProductThumbnail name={product.name} thumbnailUrl={product.thumbnail_url} />
          {!product.in_stock && <div className="absolute inset-0 bg-white/60 flex items-center justify-center"><span className="text-xs font-bold text-slate-500 bg-white px-2 py-1 rounded-full border">Hết hàng</span></div>}
        </div>
      </Link>
      <div className="p-3.5 sm:p-4">
        <p className="text-xs text-slate-400">{category && displayCatalogLabel(category.name)}</p>
        <Link href={`/san-pham/${product.id}`}><h2 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 leading-5 min-h-10 hover:text-indigo-700 transition">{product.name}</h2></Link>
        <p className="mt-2 text-base font-black text-indigo-700">{formatVND(product.price_amount)}</p>
        <Link href={`/san-pham/${product.id}`}
          className={`mt-3 flex w-full items-center justify-center rounded-xl px-3 py-2.5 text-xs font-bold transition ${product.in_stock ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-slate-100 text-slate-400 pointer-events-none'}`}
          aria-disabled={!product.in_stock} tabIndex={product.in_stock ? 0 : -1}>
          {product.in_stock ? 'Xem chi tiết' : 'Hết hàng'}
        </Link>
      </div>
    </article>
  );
}
