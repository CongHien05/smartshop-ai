'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useAuth } from '@/components/auth/AuthProvider';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { addProductToCart, requestBusiness } from '@/lib/api/commerce';
import { formatShopFallbackName, useShopDirectory } from '@/lib/api/shop-directory';
import { filterRealProductIds, mergeUniqueById } from '@/lib/catalog-helpers';
import {
  getUserPreferences,
  setComparisonProductIds,
  subscribeRecommendationState,
} from '@/lib/recommendation-demo-engine';
import {
  LOCAL_PREFS_EVENT,
  readScopedLocalState,
  setScopedComparisonIds,
} from '@/lib/local-preferences';
import type { Category, Page, ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { ErrorRetryCard, ProductGridSkeleton } from '@/components/ui/PageState';

export default function ComparePage() {
  const { status, profile } = useAuth();
  const ownerScope = profile?.id ?? 'guest';
  const { addToast } = useToast();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [budgetLimitVnd, setBudgetLimitVnd] = useState<number | null>(null);
  const [extraProducts, setExtraProducts] = useState<ProductCard[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);

  const productsQuery = useBusinessQuery<Page<ProductCard>>('/products');
  const categoriesQuery = useBusinessQuery<Page<Category>>('/categories');

  const catalog = useMemo(
    () => mergeUniqueById(productsQuery.data?.items ?? [], extraProducts),
    [productsQuery.data, extraProducts]
  );
  const categories = useMemo(() => categoriesQuery.data?.items ?? [], [categoriesQuery.data]);
  const activeCursor = nextCursor === undefined ? (productsQuery.data?.next_cursor ?? null) : nextCursor;

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      const local = readScopedLocalState(ownerScope);
      const merged = Array.from(new Set([...local.comparisonIds, ...prefs.savedComparisonIds]));
      const cleaned = filterRealProductIds(merged).slice(0, 4);
      setSelectedIds(cleaned);
      setBudgetLimitVnd(prefs.budgetLimitVnd);
    };
    const timer = setTimeout(sync, 0);
    const unsub = subscribeRecommendationState(sync);
    window.addEventListener(LOCAL_PREFS_EVENT, sync);
    return () => {
      clearTimeout(timer);
      unsub();
      window.removeEventListener(LOCAL_PREFS_EVENT, sync);
    };
  }, [ownerScope]);

  const selectedProducts = useMemo(() => {
    const byId = new Map(catalog.map((p) => [p.id, p]));
    return selectedIds.map((id) => byId.get(id)).filter((p): p is ProductCard => Boolean(p));
  }, [catalog, selectedIds]);

  const shopDirectory = useShopDirectory(
    useMemo(() => selectedProducts.map((p) => p.shop_id), [selectedProducts])
  );

  const lowestPriceProduct = useMemo(() => {
    const inStock = selectedProducts.filter((p) => p.in_stock);
    const pool = inStock.length > 0 ? inStock : selectedProducts;
    if (pool.length === 0) return null;
    return [...pool].sort((a, b) => Number(a.price_amount) - Number(b.price_amount))[0];
  }, [selectedProducts]);

  function toggleProduct(id: string) {
    if (selectedIds.includes(id)) {
      const next = selectedIds.filter((x) => x !== id);
      setSelectedIds(next);
      setScopedComparisonIds(ownerScope, next);
      setComparisonProductIds(next);
      return;
    }
    if (selectedIds.length >= 4) {
      addToast('Chỉ so sánh tối đa 4 sản phẩm cùng lúc.', 'warning');
      return;
    }
    const next = [...selectedIds, id];
    setSelectedIds(next);
    setScopedComparisonIds(ownerScope, next);
    setComparisonProductIds(next);
  }

  function clearAll() {
    setSelectedIds([]);
    setScopedComparisonIds(ownerScope, []);
    setComparisonProductIds([]);
  }

  async function handleLoadMore() {
    if (!activeCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await requestBusiness<Page<ProductCard>>(
        `/products?cursor=${encodeURIComponent(activeCursor)}`
      );
      setExtraProducts((prev) => mergeUniqueById(prev, page.items));
      setNextCursor(page.next_cursor ?? null);
    } catch (cause) {
      addToast(cause instanceof Error ? cause.message : 'Không thể tải thêm sản phẩm.', 'error');
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleAddCart(product: ProductCard) {
    if (!product.in_stock || addingId) return;
    if (status !== 'authenticated') {
      addToast('Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.', 'warning');
      return;
    }
    setAddingId(product.id);
    try {
      await addProductToCart(product.id, 1);
      addToast(`Đã thêm "${product.name}" vào giỏ hàng.`, 'success');
    } catch (cause) {
      addToast(cause instanceof Error ? cause.message : 'Không thể thêm vào giỏ hàng.', 'error');
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)]">
      <Header />
      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-8 lg:px-8 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Đối chiếu dữ liệu thật từ danh mục
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              So sánh sản phẩm ({selectedProducts.length}/4)
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              So sánh trực tiếp giá niêm yết, tồn kho, gian hàng và mức phù hợp ngân sách từ danh mục thực tế.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/ngan-sach"
              className="inline-flex min-h-10 items-center px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-indigo-300 transition"
            >
              Đặt ngân sách{budgetLimitVnd ? ` (${formatVND(String(budgetLimitVnd))})` : ''}
            </Link>
            <Link
              href="/san-pham"
              className="inline-flex min-h-10 items-center px-4 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              Xem toàn bộ sản phẩm
            </Link>
          </div>
        </div>

        {/* Product selector from REAL API */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Chọn 2–4 sản phẩm từ gian hàng ({catalog.length} sản phẩm đã tải)
            </h2>
            {selectedProducts.length > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="text-xs font-semibold text-slate-500 hover:text-red-600 transition"
              >
                Bỏ chọn tất cả
              </button>
            )}
          </div>

          {productsQuery.loading ? (
            <ProductGridSkeleton count={4} />
          ) : productsQuery.error ? (
            <ErrorRetryCard message={productsQuery.error} onRetry={productsQuery.retry} />
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {catalog.map((p) => {
                  const active = selectedIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleProduct(p.id)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <span>{active ? '✓' : '+'}</span>
                      <span className="max-w-52 truncate">{p.name}</span>
                      <span className={active ? 'text-indigo-100' : 'text-slate-400'}>
                        ({formatVND(p.price_amount)})
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeCursor && (
                <button
                  type="button"
                  onClick={() => void handleLoadMore()}
                  disabled={loadingMore}
                  className="text-xs font-semibold text-indigo-600 hover:underline disabled:opacity-50"
                >
                  {loadingMore ? 'Đang tải thêm sản phẩm…' : '+ Tải thêm sản phẩm từ danh mục'}
                </button>
              )}
            </>
          )}
        </section>

        {/* Comparison Table */}
        {selectedProducts.length < 2 ? (
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Chọn ít nhất 2 sản phẩm phía trên để xem bảng đối chiếu chi tiết.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Bạn cũng có thể bấm &ldquo;+ Thêm vào so sánh&rdquo; từ bất kỳ trang chi tiết sản phẩm nào.
            </p>
          </div>
        ) : (
          <>
            {lowestPriceProduct && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                    Gợi ý theo mức giá thực tế
                  </p>
                  <p className="text-sm text-emerald-950 mt-1">
                    <strong>{lowestPriceProduct.name}</strong> có mức giá tốt nhất trong nhóm đang so sánh:{' '}
                    <strong>{formatVND(lowestPriceProduct.price_amount)}</strong>
                    {lowestPriceProduct.in_stock ? ' (Còn hàng)' : ' (Tạm hết hàng)'}.
                  </p>
                </div>
                <Link
                  href={`/san-pham/${lowestPriceProduct.id}`}
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition"
                >
                  Xem sản phẩm →
                </Link>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70">
                    <th className="p-4 text-left text-xs font-bold uppercase text-slate-500 w-40">Tiêu chí</th>
                    {selectedProducts.map((p) => (
                      <th key={p.id} className="p-4 text-left align-top">
                        <div className="space-y-2.5">
                          <Link href={`/san-pham/${p.id}`} className="block w-24 h-24 rounded-xl overflow-hidden border border-slate-200">
                            <ProductThumbnail src={p.thumbnail_url} alt={p.name} className="w-full h-full" />
                          </Link>
                          <Link href={`/san-pham/${p.id}`} className="text-sm font-bold text-slate-900 hover:text-indigo-600 line-clamp-2 block">
                            {p.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() => toggleProduct(p.id)}
                            className="text-[11px] font-medium text-slate-400 hover:text-red-600"
                          >
                            Bỏ khỏi bảng
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <th className="p-4 text-left text-xs font-semibold text-slate-500">Giá niêm yết</th>
                    {selectedProducts.map((p) => {
                      const isBest = lowestPriceProduct?.id === p.id;
                      return (
                        <td key={p.id} className={`p-4 font-black ${isBest ? 'text-emerald-700 bg-emerald-50/40' : 'text-indigo-700'}`}>
                          {formatVND(p.price_amount)}
                          {isBest && <span className="block text-[11px] font-semibold text-emerald-600 mt-0.5">Giá tốt nhất</span>}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th className="p-4 text-left text-xs font-semibold text-slate-500">Danh mục</th>
                    {selectedProducts.map((p) => (
                      <td key={p.id} className="p-4 text-slate-700">
                        {categories.find((c) => c.id === p.category_id)?.name ?? '—'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th className="p-4 text-left text-xs font-semibold text-slate-500">Cửa hàng</th>
                    {selectedProducts.map((p) => (
                      <td key={p.id} className="p-4">
                        <Link href={`/cua-hang/${p.shop_id}`} className="text-indigo-600 font-medium hover:underline">
                          {formatShopFallbackName(p.shop_id, shopDirectory[p.shop_id]?.name)}
                        </Link>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th className="p-4 text-left text-xs font-semibold text-slate-500">Tình trạng kho</th>
                    {selectedProducts.map((p) => (
                      <td key={p.id} className="p-4">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${p.in_stock ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
                          {p.in_stock ? 'Còn hàng' : 'Hết hàng'}
                        </span>
                      </td>
                    ))}
                  </tr>
                  {budgetLimitVnd !== null && (
                    <tr>
                      <th className="p-4 text-left text-xs font-semibold text-slate-500">
                        So với ngân sách ({formatVND(String(budgetLimitVnd))})
                      </th>
                      {selectedProducts.map((p) => {
                        const diff = budgetLimitVnd - Number(p.price_amount);
                        return (
                          <td key={p.id} className={`p-4 text-xs font-semibold ${diff >= 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {diff >= 0 ? `Trong ngân sách (còn ${formatVND(String(diff))})` : `Vượt ${formatVND(String(Math.abs(diff)))}`}
                          </td>
                        );
                      })}
                    </tr>
                  )}
                  <tr>
                    <th className="p-4 text-left text-xs font-semibold text-slate-500">Thao tác</th>
                    {selectedProducts.map((p) => (
                      <td key={p.id} className="p-4">
                        <div className="flex flex-col gap-2 max-w-44">
                          <button
                            type="button"
                            disabled={!p.in_stock || addingId === p.id}
                            onClick={() => void handleAddCart(p)}
                            className="min-h-9 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-45 transition"
                          >
                            {addingId === p.id ? 'Đang thêm…' : p.in_stock ? 'Thêm vào giỏ' : 'Hết hàng'}
                          </button>
                          <Link
                            href={`/san-pham/${p.id}`}
                            className="min-h-9 inline-flex items-center justify-center px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
                          >
                            Xem chi tiết
                          </Link>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
