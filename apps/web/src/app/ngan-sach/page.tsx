'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useAuth } from '@/components/auth/AuthProvider';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { addProductToCart, requestBusiness } from '@/lib/api/commerce';
import { formatShopFallbackName, useShopDirectory } from '@/lib/api/shop-directory';
import { mergeUniqueById } from '@/lib/catalog-helpers';
import {
  getUserPreferences,
  setBudgetConfig,
  subscribeRecommendationState,
} from '@/lib/recommendation-demo-engine';
import type { Cart, Category, Page, ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { ErrorRetryCard, ProductGridSkeleton } from '@/components/ui/PageState';

const PRESET_BUDGETS = [100_000, 200_000, 500_000, 1_000_000, 2_000_000];

export default function BudgetGuardianPage() {
  const { status, profile } = useAuth();
  const { addToast } = useToast();
  const isBuyer = Boolean(
    status === 'authenticated' &&
      profile &&
      (profile.roles.includes('customer') || profile.roles.includes('seller'))
  );

  const [budgetInput, setBudgetInput] = useState<string>('500000');
  const [selectedCatId, setSelectedCatId] = useState<string>('');
  const [filterByRemaining, setFilterByRemaining] = useState(false);
  const [extraProducts, setExtraProducts] = useState<ProductCard[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);

  const productsQuery = useBusinessQuery<Page<ProductCard>>('/products');
  const categoriesQuery = useBusinessQuery<Page<Category>>('/categories');
  const cartQuery = useBusinessQuery<Cart>(isBuyer ? '/cart' : null);

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      if (prefs.budgetLimitVnd !== null) {
        setBudgetInput(String(prefs.budgetLimitVnd));
      }
    };
    sync();
    return subscribeRecommendationState(sync);
  }, []);

  const catalog = useMemo(
    () => mergeUniqueById(productsQuery.data?.items ?? [], extraProducts),
    [productsQuery.data, extraProducts]
  );
  const categories = useMemo(() => categoriesQuery.data?.items ?? [], [categoriesQuery.data]);
  const cartItems = useMemo(() => (isBuyer ? cartQuery.data?.items ?? [] : []), [isBuyer, cartQuery.data]);
  const activeCursor = nextCursor === undefined ? (productsQuery.data?.next_cursor ?? null) : nextCursor;

  const cartShopIds = useMemo(() => cartItems.map((i) => i.shop_id), [cartItems]);
  const shopDirectory = useShopDirectory(cartShopIds);

  const parsedBudget = useMemo(() => {
    const cleaned = Number(budgetInput.replace(/[^\d]/g, ''));
    return cleaned > 0 ? cleaned : null;
  }, [budgetInput]);

  const cartTotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + (item.product ? Number(item.product.price_amount) * Number(item.quantity) : 0),
        0
      ),
    [cartItems]
  );

  const cartByShop = useMemo(() => {
    const map: Record<string, { shopId: string; total: number; count: number }> = {};
    for (const item of cartItems) {
      if (!item.product) continue;
      if (!map[item.shop_id]) map[item.shop_id] = { shopId: item.shop_id, total: 0, count: 0 };
      map[item.shop_id].total += Number(item.product.price_amount) * Number(item.quantity);
      map[item.shop_id].count += Number(item.quantity);
    }
    return Object.values(map);
  }, [cartItems]);

  const overBudget = parsedBudget !== null && cartTotal > parsedBudget;
  const remaining = parsedBudget !== null ? Math.max(0, parsedBudget - cartTotal) : null;
  const effectiveCap = filterByRemaining ? remaining : parsedBudget;

  const matchingProducts = useMemo(() => {
    return catalog
      .filter((p) => {
        if (!p.in_stock) return false;
        if (selectedCatId && p.category_id !== selectedCatId) return false;
        if (effectiveCap !== null && Number(p.price_amount) > effectiveCap) return false;
        return true;
      })
      .sort((a, b) => Number(a.price_amount) - Number(b.price_amount));
  }, [catalog, selectedCatId, effectiveCap]);

  function applyBudget(amount: number | null) {
    setBudgetInput(amount ? String(amount) : '');
    setBudgetConfig({ budgetLimitVnd: amount });
    addToast(
      amount ? `Đã đặt hạn mức chi tiêu ${formatVND(String(amount))}.` : 'Đã xóa hạn mức chi tiêu.',
      'info'
    );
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
    if (!isBuyer) {
      addToast('Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.', 'warning');
      return;
    }
    setAddingId(product.id);
    try {
      await addProductToCart(product.id, 1);
      cartQuery.retry();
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
              Kiểm soát chi tiêu thực tế
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              Ngân sách mua sắm
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Theo dõi tổng giỏ hàng thực tế và lọc nhanh các sản phẩm phù hợp mức chi tiêu bạn đặt ra.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/so-sanh" className="inline-flex min-h-10 items-center px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-indigo-300 transition">
              So sánh sản phẩm
            </Link>
            <Link href="/ai" className="inline-flex min-h-10 items-center px-4 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition">
              Mở Trợ lý AI
            </Link>
          </div>
        </div>

        {/* Live Cart vs Budget Summary */}
        <section
          className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
            overBudget
              ? 'border-amber-300 bg-amber-50/80'
              : 'border-emerald-200 bg-emerald-50/60'
          }`}
        >
          <div className="space-y-1">
            <p className={`text-xs font-bold uppercase tracking-wide ${overBudget ? 'text-amber-800' : 'text-emerald-800'}`}>
              {!isBuyer
                ? 'Đang xem với tư cách Khách (Giỏ hàng: 0 ₫)'
                : overBudget
                ? 'Cảnh báo vượt hạn mức ngân sách'
                : 'Chi tiêu trong ngân sách'}
            </p>
            <p className="text-sm text-slate-800">
              Tổng giỏ hàng hiện tại: <strong>{formatVND(String(cartTotal))}</strong>
              {parsedBudget !== null ? (
                <>
                  {' '}/ Ngân sách đặt ra: <strong>{formatVND(String(parsedBudget))}</strong>
                  {overBudget
                    ? ` (Vượt ${formatVND(String(cartTotal - parsedBudget))})`
                    : ` (Còn dư ${formatVND(String(remaining ?? 0))})`}
                </>
              ) : null}
            </p>
            <p className="text-xs text-slate-500">
              Tổng thanh toán chính thức luôn được xác nhận từ hệ thống tại bước báo giá thanh toán.
            </p>
          </div>
          {isBuyer ? (
            <Link href="/gio-hang" className="inline-flex min-h-10 items-center px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:border-indigo-300 transition">
              Xem giỏ hàng →
            </Link>
          ) : (
            <Link href="/dang-nhap?next=%2Fngan-sach" className="inline-flex min-h-10 items-center px-4 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition">
              Đăng nhập xem giỏ hàng thật
            </Link>
          )}
        </section>

        {/* Real Cart breakdown by Seller (ONLY when logged in & non-empty) */}
        {cartByShop.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Phân bổ giỏ hàng theo cửa hàng (1 Cửa hàng / 1 Đơn hàng)
              </h2>
              <Link href="/gio-hang" className="text-xs font-semibold text-indigo-600 hover:underline">
                Chọn đơn ở Giỏ hàng →
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cartByShop.map((g) => (
                <div key={g.shopId} className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {formatShopFallbackName(g.shopId, shopDirectory[g.shopId]?.name)}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">{g.count} sản phẩm</p>
                  <p className="text-base font-black text-indigo-700 mt-2">{formatVND(String(g.total))}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Budget Controls */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Thiết lập hạn mức &amp; bộ lọc</h2>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="number"
              min={0}
              value={budgetInput}
              onChange={(e) => {
                setBudgetInput(e.target.value);
                const val = Number(e.target.value.replace(/[^\d]/g, ''));
                setBudgetConfig({ budgetLimitVnd: val > 0 ? val : null });
              }}
              aria-label="Ngân sách tối đa (VNĐ)"
              placeholder="Ví dụ: 500000"
              className="w-48 min-h-10 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
            />
            <div className="flex flex-wrap gap-1.5">
              {PRESET_BUDGETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => applyBudget(amt)}
                  className={`min-h-9 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                    parsedBudget === amt
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {(amt / 1000).toLocaleString('vi-VN')}K
                </button>
              ))}
              {parsedBudget !== null && (
                <button
                  type="button"
                  onClick={() => applyBudget(null)}
                  className="min-h-9 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:text-red-600"
                >
                  Xóa mức
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setSelectedCatId('')}
              className={`min-h-8 px-3 py-1 rounded-full text-xs font-semibold border ${
                !selectedCatId ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              Tất cả danh mục
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCatId(selectedCatId === cat.id ? '' : cat.id)}
                className={`min-h-8 px-3 py-1 rounded-full text-xs font-semibold border ${
                  selectedCatId === cat.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {isBuyer && parsedBudget !== null && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={filterByRemaining}
                onChange={(e) => setFilterByRemaining(e.target.checked)}
                className="accent-indigo-600 w-4 h-4"
              />
              Chỉ hiển thị sản phẩm nằm trong ngân sách còn lại sau giỏ hàng ({formatVND(String(remaining ?? 0))})
            </label>
          )}
        </section>

        {/* Filtered Real Products */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-slate-900">
              Sản phẩm phù hợp hạn mức ({matchingProducts.length})
            </h2>
            {activeCursor && (
              <button
                type="button"
                onClick={() => void handleLoadMore()}
                disabled={loadingMore}
                className="text-xs font-semibold text-indigo-600 hover:underline disabled:opacity-50"
              >
                {loadingMore ? 'Đang tải…' : '+ Tải thêm từ danh mục'}
              </button>
            )}
          </div>

          {productsQuery.loading ? (
            <ProductGridSkeleton count={8} />
          ) : productsQuery.error ? (
            <ErrorRetryCard message={productsQuery.error} onRetry={productsQuery.retry} />
          ) : matchingProducts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Không có sản phẩm còn hàng nào phù hợp mức ngân sách hiện tại.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilterByRemaining(false);
                  setSelectedCatId('');
                  applyBudget(null);
                }}
                className="mt-4 min-h-10 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition"
              >
                Xem toàn bộ sản phẩm
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {matchingProducts.map((p) => (
                <article key={p.id} className="rounded-2xl border border-slate-100 bg-white overflow-hidden shadow-xs hover:shadow-md transition flex flex-col">
                  <Link href={`/san-pham/${p.id}`} className="block aspect-square overflow-hidden">
                    <ProductThumbnail src={p.thumbnail_url} alt={p.name} className="w-full h-full" />
                  </Link>
                  <div className="p-3.5 flex flex-col flex-1">
                    <Link href={`/san-pham/${p.id}`} className="text-sm font-semibold text-slate-900 line-clamp-2 min-h-10 hover:text-indigo-700">
                      {p.name}
                    </Link>
                    <p className="text-base font-black text-indigo-700 mt-1.5">{formatVND(p.price_amount)}</p>
                    <button
                      type="button"
                      disabled={addingId === p.id}
                      onClick={() => void handleAddCart(p)}
                      className="mt-auto pt-3 w-full"
                    >
                      <span className="flex min-h-10 w-full items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition">
                        {addingId === p.id ? 'Đang thêm…' : 'Thêm vào giỏ'}
                      </span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
