'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useShoppingCatalog } from '@/lib/api/use-shopping-catalog';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { useAuth } from '@/components/auth/AuthProvider';
import type { Cart } from '@/lib/types';
import { sameProductType } from '../../../../shared/shopping-tools';
import { formatVND, calculateSelectionTotal } from '@/lib/utils';
import {
  getUserPreferences,
  setBudgetConfig,
  setPreferredCategories,
  subscribeRecommendationState,
} from '@/lib/recommendation-demo-engine';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';

const PRESET_BUDGETS = [300000, 500000, 1000000, 1500000, 2500000];

export default function BudgetGuardianPage() {
  const [budgetInput, setBudgetInput] = useState<string>('500000');
  const [preferredCats, setPreferredCats] = useState<string[]>([]);
  const catalog = useShoppingCatalog();
  const { profile, status } = useAuth();
  const cart = useBusinessQuery<Cart>(status === 'authenticated' && profile?.roles.includes('customer') ? '/cart' : null, undefined, profile?.id);
  const products = catalog.data?.products ?? [];
  const categories = catalog.data?.categories ?? [];
  const cartItems = cart.data?.items ?? [];
  const { addToast } = useToast();

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      if (prefs.budgetLimitVnd !== null) {
        setBudgetInput(String(prefs.budgetLimitVnd));
      }
      setPreferredCats(prefs.preferredCategoryIds);
    };
    sync();
    return subscribeRecommendationState(sync);
  }, []);

  const parsedBudget = useMemo(() => {
    const n = Number(budgetInput.replace(/[^\d]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [budgetInput]);

  const cartTotal = calculateSelectionTotal(cartItems);
  const cartOverBudget = parsedBudget !== null && cartTotal > parsedBudget;
  const remaining = parsedBudget === null ? null : Math.max(0, parsedBudget - cartTotal);
  const cartBySeller = useMemo(() => {
    const groups = new Map<string, { shopName: string; total: number; itemCount: number }>();
    for (const item of cartItems) {
      if (!item.product) continue;
      const group = groups.get(item.shop_id) ?? { shopName: catalog.data?.shops.get(item.shop_id) ?? 'Cửa hàng', total: 0, itemCount: 0 };
      group.total += Number(item.product.price_amount) * item.quantity;
      group.itemCount += item.quantity;
      groups.set(item.shop_id, group);
    }
    return [...groups].map(([shopId, info]) => ({ shopId, ...info }));
  }, [cartItems, catalog.data]);

  const handleApply = () => {
    setPreferredCategories(preferredCats);
    setBudgetConfig({ budgetLimitVnd: parsedBudget, mustHaveRequirements: [], optionalRequirements: [] });
    addToast('Đã lưu hạn mức để so sánh sản phẩm.', 'success');
  };
  const handleClearBudget = () => {
    setBudgetInput('');
    setPreferredCats([]);
    setPreferredCategories([]);
    setBudgetConfig({ budgetLimitVnd: null, mustHaveRequirements: [], optionalRequirements: [] });
  };
  const activeCategoryIds = preferredCats.filter(id => categories.some(category => category.id === id));
  const underBudgetProducts = products.filter(p => p.in_stock &&
    (parsedBudget === null || Number(p.price_amount) <= parsedBudget) &&
    (!activeCategoryIds.length || activeCategoryIds.includes(p.category_id)))
    .sort((a,b) => Number(a.price_amount)-Number(b.price_amount));
  const cheaperAlternatives = !cartOverBudget ? [] : cartItems.flatMap(item => {
    const current = item.product;
    if (!current) return [];
    const alt = products.filter(p => p.in_stock && p.id !== current.id && sameProductType(current,p) &&
      Number(p.price_amount) < Number(current.price_amount))
      .sort((a,b) => Number(a.price_amount)-Number(b.price_amount))[0];
    return alt ? [{ cartItemName:current.name, cartItemPrice:current.price_amount, alternativeName:alt.name,
      alternativeId:alt.id, alternativePrice:alt.price_amount, reason:'Cùng loại sản phẩm, giá niêm yết thấp hơn.' }] : [];
  });

  const toggleItem = (list: string[], setList: (v: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-8 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Quản lý ngân sách
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              Quản lý ngân sách mua sắm
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Đặt hạn mức chi tiêu, đối chiếu giá và giỏ hàng để cảnh báo vượt ngân sách.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/so-sanh"
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              So sánh sản phẩm
            </Link>
            <Link
              href="/ai"
              className="px-3.5 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              Mở Trợ lý AI
            </Link>
          </div>
        </div>

        {catalog.loading && <p role="status">Đang tải danh mục sản phẩm…</p>}
        {catalog.error && <p role="alert">{catalog.error}</p>}
        {cart.error && <p role="alert">{cart.error}</p>}
        {/* Cart Budget Warning Banner */}
        <section
          className={`rounded-2xl border p-5 ${
            cartOverBudget
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide">
                {cart.loading ? 'Đang tải giỏ hàng…' : cart.error ? 'Chưa đọc được giỏ hàng' : status === 'guest' ? 'Đăng nhập để đọc giỏ hàng' : cartOverBudget ? '⚠ Cảnh báo vượt ngân sách ước tính' : 'Giỏ hàng ước tính'}
              </p>
              <p className="text-sm mt-1">
                Tổng ước tính giỏ hàng hiện tại:{' '}
                <strong className="font-bold">{formatVND(String(cartTotal))}</strong>
                {parsedBudget !== null && (
                  <>
                    {' '}
                    / Ngân sách đặt ra: <strong>{formatVND(String(parsedBudget))}</strong>
                    {remaining !== null && !cartOverBudget && <span className="ml-1"> · Còn {formatVND(String(remaining))}</span>}
                    {cartOverBudget && (
                      <span className="ml-1 font-semibold text-rose-700">
                        (Vượt {formatVND(String(cartTotal - parsedBudget))})
                      </span>
                    )}
                  </>
                )}
              </p>
              <p className="text-[11px] opacity-80 mt-1">
                Giá niêm yết và tổng tiền tạm tính. Giá cuối cùng và tồn kho được xác nhận khi thanh toán.
                {cartItems.some(item => !item.product) && ' Một số mặt hàng không còn giá hiện hành chưa được tính.'}
              </p>
            </div>
            <Link
              href="/gio-hang"
              className="shrink-0 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition text-center"
            >
              Kiểm tra Giỏ hàng →
            </Link>
          </div>
        </section>

        {/* Seller Checkout Planner (Pro: respects 1-Seller-per-Checkout rule) */}
        {cartBySeller.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Phân bổ giỏ hàng theo cửa hàng (Mỗi đơn một cửa hàng)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {cartBySeller.length > 1
                    ? `Giỏ hàng hiện có sản phẩm từ ${cartBySeller.length} cửa hàng khác nhau — khi thanh toán sẽ cần tách thành ${cartBySeller.length} đơn riêng.`
                    : 'Giỏ hàng hiện chỉ có một cửa hàng, sẵn sàng thanh toán gộp.'}
                </p>
              </div>
              <Link
                href="/gio-hang"
                className="text-xs font-semibold text-indigo-600 hover:underline shrink-0"
              >
                Chọn đơn ở Giỏ hàng →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {cartBySeller.map((g) => {
                const over = parsedBudget !== null && g.total > parsedBudget;
                return (
                  <div
                    key={g.shopId}
                    className={`rounded-xl border p-4 ${
                      over ? 'border-amber-300 bg-amber-50/50' : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{g.shopName}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{g.itemCount} sản phẩm</p>
                    <p className="text-base font-black text-indigo-600 mt-2">
                      {formatVND(String(g.total))}
                    </p>
                    {parsedBudget !== null && (
                      <p className={`text-[11px] font-medium mt-1 ${over ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {over
                          ? `Vượt ngân sách ${formatVND(String(g.total - parsedBudget))}`
                          : 'Nằm trong ngân sách'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Budget Configuration Form */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
            <div>
              <label htmlFor="budget-input" className="block text-sm font-bold text-slate-900 mb-2">
                1. Tổng ngân sách tối đa (VND)
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="budget-input"
                  type="number"
                  min={0}
                  step={50000}
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  placeholder="Ví dụ: 500000"
                  className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_BUDGETS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBudgetInput(String(val))}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                        parsedBudget === val
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {(val / 1000).toLocaleString('vi-VN')}K
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-slate-900 mb-2">2. Danh mục ưu tiên</p>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => {
                  const selected = preferredCats.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleItem(preferredCats, setPreferredCats, cat.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                        selected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {selected ? '✓ ' : '+ '}
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleApply}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition shadow-sm"
              >
                Lưu hạn mức để so sánh
              </button>
              <button
                type="button"
                onClick={handleClearBudget}
                className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
              >
                Đặt lại
              </button>
            </div>
          </div>

          {/* Cheaper Alternatives */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              Lựa chọn thay thế giá thấp hơn
            </h2>
            <p className="text-xs text-slate-500">
              So sánh các phương án có giá niêm yết thấp hơn so với sản phẩm trong giỏ hàng khi vượt ngân sách.
            </p>
            {cheaperAlternatives.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 text-center">
                Không có gợi ý thay thế nào cần thiết với mức ngân sách hiện tại.
              </div>
            ) : (
              <div className="space-y-3">
                {cheaperAlternatives.map((alt, i) => (
                  <div key={i} className="rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-1.5">
                    <p className="text-[11px] text-slate-500">
                      Thay cho <span className="font-medium text-slate-700">{alt.cartItemName}</span> ({formatVND(alt.cartItemPrice)})
                    </p>
                    <Link
                      href={`/san-pham/${alt.alternativeId}`}
                      className="block text-xs font-bold text-indigo-600 hover:underline"
                    >
                      {alt.alternativeName} — {formatVND(alt.alternativePrice)}
                    </Link>
                    <p className="text-[11px] text-slate-600">{alt.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Suitable Products Under Budget */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Sản phẩm phù hợp trong ngân sách ({underBudgetProducts.length})
            </h2>
            <span className="text-xs text-slate-500">
              Đã lọc còn hàng · Sắp xếp giá tăng dần
            </span>
          </div>

          {underBudgetProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Không có sản phẩm nào khớp đồng thời mức ngân sách và danh mục đã chọn. Hãy tăng ngân sách hoặc bỏ bớt bộ lọc danh mục.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {underBudgetProducts.map((p) => (
                <Link
                  key={p.id}
                  href={`/san-pham/${p.id}`}
                  className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-indigo-300 hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-indigo-50 flex items-center justify-center mb-3">
                      <ProductThumbnail
                        name={p.name}
                        thumbnailUrl={p.thumbnail_url}
                        initialClassName="font-black text-indigo-500 text-lg"
                      />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 line-clamp-2">
                      {p.name}
                    </h3>
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-bold text-indigo-600">
                      {formatVND(p.price_amount)}
                    </span>
                    <span className="text-[11px] text-emerald-600 font-medium">
                      Đạt ngân sách
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

      </main>

      <Footer />
    </div>
  );
}
