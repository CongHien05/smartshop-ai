'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_CATEGORIES, MOCK_PRODUCTS, MOCK_CART, MOCK_SHOPS } from '@/lib/mocks';
import { formatVND, calculateSelectionTotal } from '@/lib/utils';
import {
  getUserPreferences,
  setBudgetConfig,
  setPreferredCategories,
  getRecommendedProducts,
  subscribeRecommendationState,
  REQUIREMENT_OPTIONS,
} from '@/lib/recommendation-demo-engine';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';

const PRESET_BUDGETS = [300000, 500000, 1000000, 1500000, 2500000];

export default function BudgetGuardianPage() {
  const [budgetInput, setBudgetInput] = useState<string>('500000');
  const [preferredCats, setPreferredCats] = useState<string[]>([]);
  const [mustHave, setMustHave] = useState<string[]>([]);
  const [optionalReqs, setOptionalReqs] = useState<string[]>([]);
  const { addToast } = useToast();

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      if (prefs.budgetLimitVnd !== null) {
        setBudgetInput(String(prefs.budgetLimitVnd));
      }
      setPreferredCats(prefs.preferredCategoryIds);
      setMustHave(prefs.mustHaveRequirements);
      setOptionalReqs(prefs.optionalRequirements);
    };
    sync();
    return subscribeRecommendationState(sync);
  }, []);

  const parsedBudget = useMemo(() => {
    const n = Number(budgetInput.replace(/[^\d]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [budgetInput]);

  // Estimate current cart total from Demo cart + group by Seller
  const cartTotal = useMemo(() => calculateSelectionTotal(MOCK_CART.items), []);
  const cartOverBudget = parsedBudget !== null && cartTotal > parsedBudget;

  const cartBySeller = useMemo(() => {
    const groups = new Map<string, { shopName: string; total: number; itemCount: number }>();
    for (const item of MOCK_CART.items) {
      if (!item.product) continue;
      const shop = MOCK_SHOPS.find((s) => s.id === item.shop_id);
      const prev = groups.get(item.shop_id) ?? {
        shopName: shop?.name ?? item.shop_id,
        total: 0,
        itemCount: 0,
      };
      prev.total += Number(item.product.price_amount) * item.quantity;
      prev.itemCount += item.quantity;
      groups.set(item.shop_id, prev);
    }
    return Array.from(groups.entries()).map(([shopId, info]) => ({ shopId, ...info }));
  }, []);

  // Apply changes to recommendation engine
  const handleApply = () => {
    setPreferredCategories(preferredCats);
    setBudgetConfig({
      budgetLimitVnd: parsedBudget,
      mustHaveRequirements: mustHave,
      optionalRequirements: optionalReqs,
    });
    addToast('Đã cập nhật cấu hình ngân sách & nhu cầu cho hệ thống gợi ý AI.', 'success');
  };

  const handleClearBudget = () => {
    setBudgetInput('');
    setBudgetConfig({
      budgetLimitVnd: null,
      mustHaveRequirements: [],
      optionalRequirements: [],
    });
    setMustHave([]);
    setOptionalReqs([]);
    addToast('Đã xóa giới hạn ngân sách.', 'info');
  };

  // Suitable products under budget
  const underBudgetProducts = useMemo(() => {
    return MOCK_PRODUCTS.filter((p) => {
      if (!p.in_stock) return false;
      if (parsedBudget !== null && Number(p.price_amount) > parsedBudget) return false;
      if (preferredCats.length > 0 && !preferredCats.includes(p.category_id)) return false;
      return true;
    }).sort((a, b) => Number(a.price_amount) - Number(b.price_amount));
  }, [parsedBudget, preferredCats]);

  // Less expensive alternatives for cart items or over-budget items
  const cheaperAlternatives = useMemo(() => {
    if (!parsedBudget) return [];
    const results: Array<{
      cartItemName: string;
      cartItemPrice: string;
      alternativeName: string;
      alternativeId: string;
      alternativePrice: string;
      reason: string;
    }> = [];

    for (const item of MOCK_CART.items) {
      if (!item.product) continue;
      const itemPrice = Number(item.product.price_amount);
      if (itemPrice <= parsedBudget && !cartOverBudget) continue;

      const alt = MOCK_PRODUCTS.find(
        (p) =>
          p.in_stock &&
          p.id !== item.product_id &&
          p.category_id === item.product!.category_id &&
          Number(p.price_amount) < itemPrice
      ) ?? MOCK_PRODUCTS.find(
        (p) => p.in_stock && p.id !== item.product_id && Number(p.price_amount) <= parsedBudget
      );

      if (alt) {
        const sameCat = alt.category_id === item.product.category_id;
        results.push({
          cartItemName: item.product.name,
          cartItemPrice: item.product.price_amount,
          alternativeName: alt.name,
          alternativeId: alt.id,
          alternativePrice: alt.price_amount,
          reason: sameCat
            ? `Cùng danh mục với "${item.product.name}" nhưng có mức giá niêm yết thấp hơn.`
            : `Sản phẩm còn hàng có mức giá nằm trong ngưỡng ngân sách ${formatVND(String(parsedBudget))}.`,
        });
      }
    }
    return results;
  }, [parsedBudget, cartOverBudget]);

  // Live recommendations preview
  const recommendedPreview = useMemo(() => getRecommendedProducts(4), [
    parsedBudget,
    preferredCats,
    mustHave,
    optionalReqs,
  ]);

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
              Budget Guardian
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              Trợ lý Kiểm soát Ngân sách Mua sắm
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Đặt ngưỡng chi tiêu, khai báo nhu cầu bắt buộc/tùy chọn để AI xếp hạng sản phẩm phù hợp và cảnh báo vượt ngân sách.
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
                {cartOverBudget ? '⚠ Cảnh báo vượt ngân sách ước tính' : '✓ Giỏ hàng ước tính trong tầm kiểm soát'}
              </p>
              <p className="text-sm mt-1">
                Tổng ước tính giỏ hàng Demo hiện tại:{' '}
                <strong className="font-bold">{formatVND(String(cartTotal))}</strong>
                {parsedBudget !== null && (
                  <>
                    {' '}
                    / Ngân sách đặt ra: <strong>{formatVND(String(parsedBudget))}</strong>
                    {cartOverBudget && (
                      <span className="ml-1 font-semibold text-rose-700">
                        (Vượt {formatVND(String(cartTotal - parsedBudget))})
                      </span>
                    )}
                  </>
                )}
              </p>
              <p className="text-[11px] opacity-80 mt-1">
                Lưu ý minh bạch: Đây là giá Demo hiển thị &amp; tổng ước tính tạm thời. Giá xác nhận cuối cùng, tồn kho và phí giao hàng do Backend tính toán tại bước Checkout (<code>POST /checkout/quote</code>).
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
                  Phân bổ Giỏ hàng theo Seller (Quy tắc 1 Seller / 1 Đơn Checkout)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {cartBySeller.length > 1
                    ? `Giỏ hàng hiện có sản phẩm từ ${cartBySeller.length} Seller khác nhau — khi thanh toán sẽ cần tách thành ${cartBySeller.length} đơn riêng.`
                    : 'Giỏ hàng hiện chỉ có 1 Seller, sẵn sàng thanh toán gộp.'}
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
                {MOCK_CATEGORIES.map((cat) => {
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900 mb-2">3. Yêu cầu bắt buộc</p>
                <div className="space-y-1.5">
                  {REQUIREMENT_OPTIONS.map((opt) => {
                    const active = mustHave.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleItem(mustHave, setMustHave, opt.id)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-sm font-bold text-slate-900 mb-2">4. Yêu cầu tùy chọn</p>
                <div className="space-y-1.5">
                  {REQUIREMENT_OPTIONS.map((opt) => {
                    const active = optionalReqs.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleItem(optionalReqs, setOptionalReqs, opt.id)}
                          className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleApply}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition shadow-sm"
              >
                Áp dụng vào Gợi ý AI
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

        {/* Preview effect on AI Ranking */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-1">
            Ảnh hưởng lên xếp hạng AI (xem trước)
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Thứ tự gợi ý sau khi áp dụng cấu hình ngân sách và yêu cầu của bạn.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recommendedPreview.map((r) => (
              <div key={r.product.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <Link
                  href={`/san-pham/${r.product.id}`}
                  className="text-xs font-bold text-slate-900 hover:text-indigo-600 line-clamp-1"
                >
                  {r.product.name}
                </Link>
                <p className="text-xs font-semibold text-indigo-600 mt-0.5">
                  {formatVND(r.product.price_amount)}
                </p>
                <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{r.reason}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
