'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useAuth } from '@/components/auth/AuthProvider';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { addProductToCart, requestBusiness } from '@/lib/api/commerce';
import { formatShopFallbackName, useShopDirectory } from '@/lib/api/shop-directory';
import { matchesVietnameseQuery, mergeUniqueById, normalizeVietnamese } from '@/lib/catalog-helpers';
import type { Category, Page, ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { ErrorRetryCard, ProductGridSkeleton } from '@/components/ui/PageState';

const SAMPLE_MISSIONS = [
  'Ngân sách 300k chọn gương trang trí và tranh in cho phòng khách',
  'Ngân sách 500k mua quà tặng gồm bát trà và bình gốm',
  'Tìm giỏ đan và vải họa tiết dưới 400k',
];

function extractBudgetFromMission(text: string): number | null {
  const norm = normalizeVietnamese(text);
  const tr = norm.match(/(\d+(?:[.,]\d+)?)\s*(trieu|tr)\b/);
  if (tr) return Math.round(Number(tr[1].replace(',', '.')) * 1_000_000);
  const k = norm.match(/(\d+(?:[.,]\d+)?)\s*k\b/);
  if (k) return Math.round(Number(k[1].replace(',', '.')) * 1_000);
  const raw = norm.match(/\b(\d{5,9})\b/);
  if (raw) return Number(raw[1]);
  return null;
}

export default function IntentPilotPage() {
  const { status } = useAuth();
  const { addToast } = useToast();

  const [mission, setMission] = useState(SAMPLE_MISSIONS[0]);
  const [budgetOverride, setBudgetOverride] = useState('');
  const [extraProducts, setExtraProducts] = useState<ProductCard[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [addingCombo, setAddingCombo] = useState(false);

  const productsQuery = useBusinessQuery<Page<ProductCard>>('/products');
  const categoriesQuery = useBusinessQuery<Page<Category>>('/categories');

  const catalog = useMemo(
    () => mergeUniqueById(productsQuery.data?.items ?? [], extraProducts),
    [productsQuery.data, extraProducts]
  );
  const categories = useMemo(() => categoriesQuery.data?.items ?? [], [categoriesQuery.data]);
  const activeCursor = nextCursor === undefined ? (productsQuery.data?.next_cursor ?? null) : nextCursor;

  const budgetVnd = useMemo(() => {
    const manual = Number(budgetOverride.replace(/[^\d]/g, ''));
    if (manual > 0) return manual;
    return extractBudgetFromMission(mission);
  }, [budgetOverride, mission]);

  const plannedProducts = useMemo(() => {
    const inStock = catalog.filter((p) => p.in_stock);
    const words = normalizeVietnamese(mission)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 2 && !['ngan', 'sach', 'chon', 'mua', 'tim', 'cho', 'duoi', 'trieu', 'gom', 'qua', 'tang'].includes(w));

    const scored = inStock.map((p) => {
      const catName = categories.find((c) => c.id === p.category_id)?.name ?? '';
      const haystack = `${p.name} ${catName}`;
      const matchCount = words.reduce(
        (acc, w) => acc + (matchesVietnameseQuery(haystack, w) ? 1 : 0),
        0
      );
      return { product: p, matchCount };
    });

    const matched = scored.filter((s) => s.matchCount > 0).sort((a, b) => {
      if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
      return Number(a.product.price_amount) - Number(b.product.price_amount);
    });

    const pool = matched.length > 0 ? matched.map((m) => m.product) : [...inStock].sort((a, b) => Number(a.price_amount) - Number(b.price_amount));

    const picked: ProductCard[] = [];
    const seenCats = new Set<string>();
    let runningTotal = 0;

    for (const prod of pool) {
      if (picked.length >= 4) break;
      const price = Number(prod.price_amount);
      if (budgetVnd !== null && runningTotal + price > budgetVnd) continue;
      if (seenCats.has(prod.category_id) && matched.length > 2) continue;
      picked.push(prod);
      seenCats.add(prod.category_id);
      runningTotal += price;
    }

    return {
      items: picked,
      totalVnd: runningTotal,
      matchedByKeyword: matched.length > 0,
    };
  }, [catalog, categories, mission, budgetVnd]);

  const shopDirectory = useShopDirectory(
    useMemo(() => plannedProducts.items.map((p) => p.shop_id), [plannedProducts.items])
  );

  const sellerGroupCount = new Set(plannedProducts.items.map((p) => p.shop_id)).size;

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

  async function handleAddComboToCart() {
    if (addingCombo || plannedProducts.items.length === 0) return;
    if (status !== 'authenticated') {
      addToast('Vui lòng đăng nhập để thêm kế hoạch mua sắm vào giỏ hàng.', 'warning');
      return;
    }
    setAddingCombo(true);
    const succeeded: string[] = [];
    const failed: string[] = [];
    try {
      for (const product of plannedProducts.items) {
        try {
          await addProductToCart(product.id, 1);
          succeeded.push(product.name);
        } catch {
          failed.push(product.name);
        }
      }
      if (failed.length === 0) {
        addToast(`Đã thêm thành công ${succeeded.length} sản phẩm vào giỏ hàng.`, 'success');
      } else if (succeeded.length > 0) {
        addToast(`Đã thêm ${succeeded.length} món; ${failed.length} món không thêm được (${failed.join(', ')}).`, 'warning');
      } else {
        addToast('Không thể thêm các sản phẩm trong kế hoạch vào giỏ hàng.', 'error');
      }
    } finally {
      setAddingCombo(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)]">
      <Header />
      <main className="flex-1 mx-auto max-w-6xl w-full px-4 py-8 lg:px-8 space-y-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Lập kế hoạch mua sắm theo danh mục thật
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
            IntentPilot — Lập kế hoạch mua sắm
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Mô tả nhu cầu và ngân sách, hệ thống đối chiếu trực tiếp với sản phẩm đang còn hàng và tách rõ theo từng cửa hàng.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs">
          <label htmlFor="mission-input" className="block text-sm font-bold text-slate-900">
            Mô tả nhu cầu mua sắm của bạn
          </label>
          <textarea
            id="mission-input"
            rows={2}
            value={mission}
            onChange={(e) => setMission(e.target.value)}
            placeholder="Ví dụ: Ngân sách 300k chọn gương trang trí và tranh in..."
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />

          <div className="flex flex-wrap gap-2">
            {SAMPLE_MISSIONS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setMission(sample)}
                className="px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition"
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <label htmlFor="budget-override" className="text-xs font-semibold text-slate-600">
              Ngân sách tối đa (VNĐ):
            </label>
            <input
              id="budget-override"
              type="number"
              min={0}
              value={budgetOverride}
              onChange={(e) => setBudgetOverride(e.target.value)}
              placeholder={budgetVnd ? `Tự nhận diện: ${formatVND(String(budgetVnd))}` : 'Không giới hạn'}
              className="w-56 min-h-10 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
            {activeCursor && (
              <button
                type="button"
                onClick={() => void handleLoadMore()}
                disabled={loadingMore}
                className="ml-auto text-xs font-semibold text-indigo-600 hover:underline disabled:opacity-50"
              >
                {loadingMore ? 'Đang tải…' : `+ Nạp thêm sản phẩm (hiện có ${catalog.length})`}
              </button>
            )}
          </div>
        </section>

        {productsQuery.loading ? (
          <ProductGridSkeleton count={4} />
        ) : productsQuery.error ? (
          <ErrorRetryCard message={productsQuery.error} onRetry={productsQuery.retry} />
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Kế hoạch gợi ý ({plannedProducts.items.length} sản phẩm · {sellerGroupCount} cửa hàng)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {plannedProducts.matchedByKeyword
                    ? 'Khớp theo từ khóa trong danh mục đang tải.'
                    : 'Không tìm thấy sản phẩm khớp chính xác từ khóa; đang gợi ý các sản phẩm phù hợp ngân sách.'}
                  {sellerGroupCount > 1 ? ' Lưu ý: khi thanh toán sẽ tạo đơn riêng cho từng cửa hàng.' : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Tổng dự kiến</p>
                <p className="text-xl font-black text-indigo-700">{formatVND(String(plannedProducts.totalVnd))}</p>
              </div>
            </div>

            {plannedProducts.items.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">
                Không có sản phẩm còn hàng nào vừa mức ngân sách hiện tại. Hãy tăng hạn mức hoặc nạp thêm sản phẩm.
              </p>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {plannedProducts.items.map((p) => (
                    <div key={p.id} className="rounded-2xl border border-slate-100 overflow-hidden bg-slate-50/40 flex flex-col">
                      <Link href={`/san-pham/${p.id}`} className="block aspect-square overflow-hidden">
                        <ProductThumbnail src={p.thumbnail_url} alt={p.name} className="w-full h-full" />
                      </Link>
                      <div className="p-3.5 space-y-1 flex-1">
                        <p className="text-[11px] text-slate-400 truncate">
                          {formatShopFallbackName(p.shop_id, shopDirectory[p.shop_id]?.name)}
                        </p>
                        <Link href={`/san-pham/${p.id}`} className="text-sm font-semibold text-slate-900 line-clamp-2 hover:text-indigo-700">
                          {p.name}
                        </Link>
                        <p className="text-sm font-black text-indigo-700 pt-1">{formatVND(p.price_amount)}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    disabled={addingCombo}
                    onClick={() => void handleAddComboToCart()}
                    className="min-h-11 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold disabled:opacity-60 transition"
                  >
                    {addingCombo ? 'Đang thêm vào giỏ…' : `Thêm ${plannedProducts.items.length} sản phẩm vào giỏ`}
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
