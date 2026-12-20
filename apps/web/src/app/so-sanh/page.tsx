'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_PRODUCTS } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import { buildComparisonAnalysis } from '@/lib/comparison-helper';
import { formatTimestampMmSs } from '@/lib/v3-fixtures';
import {
  getUserPreferences,
  subscribeRecommendationState,
  REQUIREMENT_OPTIONS,
} from '@/lib/recommendation-demo-engine';
import { useToast } from '@/components/ui/Toast';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';

export default function ComparePage() {
  const { compareIds, toggleCompareId, clearCompareIds, addToCart } = useWebCommerce();
  const [budgetLimit, setBudgetLimit] = useState<number | null>(null);
  const [requirements, setRequirements] = useState<string[]>([]);
  const [diffOnly, setDiffOnly] = useState(false);
  const { addToast } = useToast();

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      setBudgetLimit(prefs.budgetLimitVnd);
      setRequirements(
        Array.from(new Set([...prefs.mustHaveRequirements, ...prefs.optionalRequirements]))
      );
    };
    sync();
    return subscribeRecommendationState(sync);
  }, []);

  const { rows, decision } = useMemo(
    () =>
      buildComparisonAnalysis({
        productIds: compareIds,
        budgetLimitVnd: budgetLimit,
        requirements,
      }),
    [compareIds, budgetLimit, requirements]
  );

  const visibleAlignedAttrs = useMemo(
    () =>
      diffOnly
        ? decision.alignedAttributes.filter((a) => a.differs)
        : decision.alignedAttributes,
    [decision.alignedAttributes, diffOnly]
  );

  const handleToggleProduct = (id: string) => {
    const res = toggleCompareId(id);
    if (res.limitReached) {
      addToast('Chỉ có thể so sánh tối đa 4 sản phẩm cùng lúc.', 'warning');
    }
  };

  const handleToggleReq = (reqId: string) => {
    setRequirements((prev) =>
      prev.includes(reqId) ? prev.filter((r) => r !== reqId) : [...prev, reqId]
    );
  };

  const handleAddToCart = (productId: string) => {
    const product = MOCK_PRODUCTS.find((p) => p.id === productId);
    if (!product) return;
    const res = addToCart(product, 1);
    if (res.ok) {
      addToast(`Đã thêm "${product.name}" vào giỏ hàng`, 'success');
    } else if (res.reason === 'LIMIT_REACHED') {
      addToast(`"${product.name}" đã đạt giới hạn tối đa 10 sản phẩm trong giỏ.`, 'warning');
    } else {
      addToast('Sản phẩm tạm hết hàng.', 'warning');
    }
  };

  const handleCopySummary = () => {
    if (rows.length < 2) return;
    const lines = [
      `[SmartShop AI — Tóm tắt so sánh ${rows.length} sản phẩm]`,
      ...rows.map(
        (r) =>
          `- ${r.product.name}: ${formatVND(r.product.price_amount)} (${r.budgetFitLabel}, ${r.shopName})`
      ),
      decision.isCrossCategory
        ? '* Lưu ý: Các sản phẩm khác danh mục — chỉ đối chiếu giá, tồn kho, ngân sách và nguồn dữ liệu.'
        : `1. Phù hợp yêu cầu nhất: ${decision.bestForRequirements?.productName ?? 'Chưa xác định'}`,
      `2. Phù hợp ngân sách nhất: ${decision.bestForBudget?.productName ?? 'Chưa xác định'}`,
      ...decision.tradeOffs.map((t) => `* Đánh đổi: ${t}`),
    ];
    navigator.clipboard.writeText(lines.join('\n')).then(
      () => addToast('Đã sao chép tóm tắt quyết định vào bộ nhớ tạm.', 'success'),
      () => addToast('Không thể sao chép tự động trên trình duyệt này.', 'error')
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-8 lg:px-8 space-y-8">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Quyết định mua sắm thông minh
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              So sánh sản phẩm ({compareIds.length}/4)
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Đối chiếu trực tiếp giá, chênh lệch ngân sách theo VND thật, thông số và bằng chứng video — không dùng điểm phần trăm bịa đặt.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/ngan-sach"
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              {budgetLimit ? `Ngân sách: ${formatVND(String(budgetLimit))}` : 'Đặt ngân sách'}
            </Link>
            <Link
              href="/video"
              className="px-3.5 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              Khám phá thêm qua Video
            </Link>
          </div>
        </div>

        {/* Product Selector + Requirements */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900">
                Chọn sản phẩm so sánh ({compareIds.length}/4)
              </h2>
              {compareIds.length > 0 && (
                <button
                  type="button"
                  onClick={clearCompareIds}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Xóa tất cả
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {MOCK_PRODUCTS.map((p) => {
                const active = compareIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleToggleProduct(p.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {p.name} ({formatVND(p.price_amount)})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 mb-2">
              Nhu cầu đối chiếu
            </h2>
            <p className="text-xs text-slate-500 mb-3">
              Chọn tiêu chí để lọc và đối chiếu khớp thông số thật.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {REQUIREMENT_OPTIONS.map((opt) => {
                const active = requirements.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleToggleReq(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                      active
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {active ? '✓ ' : ''}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Truthful Decision Panel */}
        <section className="bg-gradient-to-br from-indigo-50 via-white to-violet-50 rounded-2xl border border-indigo-200 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[11px] font-bold">
                {decision.isCrossCategory
                  ? 'So sánh khác danh mục (Demo)'
                  : 'Đối chiếu dữ liệu thật (Demo)'}
              </span>
              {budgetLimit !== null ? (
                <span className="text-xs font-semibold text-indigo-700">
                  Ngân sách đối chiếu: {formatVND(String(budgetLimit))}
                </span>
              ) : (
                <Link href="/ngan-sach" className="text-xs font-semibold text-indigo-600 hover:underline">
                  Chưa đặt ngân sách · Đặt ngay →
                </Link>
              )}
            </div>
            {rows.length >= 2 && (
              <button
                type="button"
                onClick={handleCopySummary}
                className="px-3 py-1.5 rounded-xl bg-white border border-indigo-200 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition"
              >
                Sao chép tóm tắt
              </button>
            )}
          </div>

          {rows.length < 2 ? (
            <p className="text-sm text-slate-600">
              Chọn ít nhất <strong>2 sản phẩm</strong> ở phía trên hoặc từ Video / Chi tiết sản phẩm để mở bảng so sánh trực diện.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              {decision.isCrossCategory ? (
                <div className="bg-amber-50 rounded-xl p-4 border border-amber-200">
                  <p className="text-xs font-bold uppercase text-amber-700">
                    Lưu ý khác danh mục
                  </p>
                  <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                    Các sản phẩm thuộc nhóm khác nhau nên chỉ đối chiếu giá, tình trạng kho, chênh lệch ngân sách và nguồn bằng chứng — không kết luận món tốt hơn toàn diện.
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-xl p-4 border border-indigo-100">
                  <p className="text-xs font-bold uppercase text-indigo-600">
                    1. Khớp nhu cầu &amp; dữ liệu tốt nhất
                  </p>
                  <p className="font-bold text-slate-900 mt-1">
                    {decision.bestForRequirements?.productName}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {decision.bestForRequirements?.reason}
                  </p>
                </div>
              )}

              <div className="bg-white rounded-xl p-4 border border-emerald-100">
                <p className="text-xs font-bold uppercase text-emerald-600">
                  2. Chi phí tối ưu nhất còn hàng
                </p>
                <p className="font-bold text-slate-900 mt-1">
                  {decision.bestForBudget?.productName}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  {decision.bestForBudget?.reason}
                </p>
              </div>

              <div className="bg-white rounded-xl p-4 border border-amber-100">
                <p className="text-xs font-bold uppercase text-amber-600">
                  3. Đánh đổi (Trade-offs)
                </p>
                <ul className="mt-1 space-y-1 text-xs text-slate-600 list-disc pl-4">
                  {decision.tradeOffs.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>

        {/* Comparison Table */}
        {rows.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {rows.length >= 2 && !decision.isCrossCategory && (
              <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <span className="text-xs font-bold text-slate-700">Bảng so sánh chi tiết</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={diffOnly}
                  onClick={() => setDiffOnly((v) => !v)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition border ${
                    diffOnly
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {diffOnly ? '✓ Đang chỉ hiện khác biệt' : 'Chỉ xem khác biệt'}
                </button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="p-4 text-xs font-bold uppercase text-slate-500 w-44">
                      Tiêu chí
                    </th>
                    {rows.map((r) => (
                      <th key={r.product.id} className="p-4 align-top min-w-[200px]">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/san-pham/${r.product.id}`}
                            className="text-sm font-bold text-slate-900 hover:text-indigo-600"
                          >
                            {r.product.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() => toggleCompareId(r.product.id)}
                            className="text-xs text-slate-400 hover:text-rose-600 px-1"
                            aria-label={`Xóa ${r.product.name}`}
                          >
                            ×
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  <tr>
                    <td className="p-4 font-semibold text-slate-700">Giá hiển thị (Demo)</td>
                    {rows.map((r) => (
                      <td key={r.product.id} className="p-4 font-bold text-indigo-600">
                        {formatVND(r.product.price_amount)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-slate-700">Chênh lệch ngân sách</td>
                    {rows.map((r) => (
                      <td key={r.product.id} className="p-4 text-xs font-semibold">
                        <span
                          className={
                            r.isWithinBudget === true
                              ? 'text-emerald-700'
                              : r.isWithinBudget === false
                              ? 'text-rose-600'
                              : 'text-slate-500'
                          }
                        >
                          {r.budgetFitLabel}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-slate-700">Danh mục / Cửa hàng</td>
                    {rows.map((r) => (
                      <td key={r.product.id} className="p-4 text-xs text-slate-600">
                        <p className="font-medium text-slate-800">{r.categoryName}</p>
                        <Link
                          href={`/cua-hang/${r.product.shop_id}`}
                          className="text-indigo-600 hover:underline"
                        >
                          {r.shopName}
                        </Link>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-slate-700">Tình trạng kho</td>
                    {rows.map((r) => (
                      <td key={r.product.id} className="p-4 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            r.product.in_stock
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {r.product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                        </span>
                      </td>
                    ))}
                  </tr>
                  {visibleAlignedAttrs.map((attr) => (
                    <tr key={attr.key} className={attr.differs ? 'bg-amber-50/40' : ''}>
                      <td className="p-4 font-semibold text-slate-700 capitalize">{attr.key}</td>
                      {attr.values.map((val, i) => (
                        <td key={`${attr.key}-${i}`} className="p-4 text-xs text-slate-700">
                          {val}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td className="p-4 font-semibold text-slate-700 align-top">Mốc bằng chứng Video</td>
                    {rows.map((r) => (
                      <td key={r.product.id} className="p-4 text-xs align-top">
                        {r.evidenceMarkers.length === 0 ? (
                          <span className="text-slate-400 italic">Chưa có thông tin</span>
                        ) : (
                          <div className="space-y-1.5">
                            {r.evidenceMarkers.map((ev) => (
                              <Link
                                key={ev.id}
                                href={`/video/${ev.videoId}?t=${ev.timestampSeconds}`}
                                className="block p-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 transition"
                              >
                                <span className="font-mono font-bold mr-1.5">
                                  {formatTimestampMmSs(ev.timestampSeconds)}
                                </span>
                                <span>{ev.title}</span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-slate-700">Thao tác</td>
                    {rows.map((r) => (
                      <td key={r.product.id} className="p-4">
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            disabled={!r.product.in_stock}
                            onClick={() => handleAddToCart(r.product.id)}
                            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition"
                          >
                            {r.product.in_stock ? 'Thêm vào giỏ' : 'Hết hàng'}
                          </button>
                          <Link
                            href={`/san-pham/${r.product.id}`}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-center text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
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
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
