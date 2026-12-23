'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_PRODUCTS, mockApi } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import { buildComparisonAnalysis } from '@/lib/comparison-helper';
import { formatTimestampMmSs } from '@/lib/v3-fixtures';
import {
  getUserPreferences,
  setComparisonProductIds,
  toggleComparisonProduct,
  subscribeRecommendationState,
  REQUIREMENT_OPTIONS,
} from '@/lib/recommendation-demo-engine';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';

export default function ComparePage() {
  const [selectedIds, setSelectedIds] = useState<string[]>(['prod-01', 'prod-09']);
  const [budgetLimit, setBudgetLimit] = useState<number | null>(null);
  const [requirements, setRequirements] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const { addToast } = useToast();

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      if (prefs.savedComparisonIds.length > 0) {
        setSelectedIds(prefs.savedComparisonIds);
      }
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
        productIds: selectedIds,
        budgetLimitVnd: budgetLimit,
        requirements,
      }),
    [selectedIds, budgetLimit, requirements]
  );

  const handleToggleProduct = (id: string) => {
    if (selectedIds.includes(id)) {
      const next = selectedIds.filter((x) => x !== id);
      setSelectedIds(next);
      setComparisonProductIds(next);
      return;
    }
    if (selectedIds.length >= 4) {
      addToast('Chỉ có thể so sánh tối đa 4 sản phẩm cùng lúc.', 'warning');
      return;
    }
    const next = [...selectedIds, id];
    setSelectedIds(next);
    setComparisonProductIds(next);
  };

  const handleToggleReq = (reqId: string) => {
    setRequirements((prev) =>
      prev.includes(reqId) ? prev.filter((r) => r !== reqId) : [...prev, reqId]
    );
  };

  const handleAddToCart = async (productId: string, name: string) => {
    setAddingId(productId);
    try {
      await mockApi.putCart({ product_id: productId, quantity: 1 });
      addToast(`Đã thêm "${name}" vào giỏ hàng (Demo)`, 'success');
    } catch {
      addToast('Không thể thêm vào giỏ hàng', 'error');
    } finally {
      setAddingId(null);
    }
  };

  const handleCopySummary = () => {
    if (rows.length < 2) return;
    const lines = [
      `[SmartShop AI — Tóm tắt so sánh ${rows.length} sản phẩm]`,
      ...rows.map((r) => `- ${r.product.name}: ${formatVND(r.product.price_amount)} (${r.shopName})`),
      `1. Phù hợp yêu cầu nhất: ${decision.bestForRequirements?.productName ?? 'Chưa xác định'}`,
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
              So sánh sản phẩm (2–4 sản phẩm)
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              So sánh trực tiếp thông số xác thực, mức độ phù hợp ngân sách và bằng chứng video giữa các sản phẩm bạn đã chọn.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/ngan-sach"
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Đặt ngân sách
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
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-slate-900">
                Chọn sản phẩm so sánh ({selectedIds.length}/4)
              </h2>
              <div className="flex items-center gap-3">
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm sản phẩm..."
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none w-44 sm:w-56"
                />
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds([]);
                      setComparisonProductIds([]);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 underline whitespace-nowrap"
                  >
                    Bỏ chọn hết
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {MOCK_PRODUCTS.filter((p) =>
                !searchTerm.trim() || p.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
              ).map((p) => {
                const active = selectedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleToggleProduct(p.id)}
                    className={`flex flex-col gap-2 p-2.5 rounded-xl text-left border transition ${
                      active
                        ? 'bg-indigo-50 border-indigo-500 ring-1 ring-indigo-300'
                        : 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-slate-100">
                      <ProductThumbnail
                        name={p.name}
                        thumbnailUrl={p.thumbnail_url}
                        initialClassName="text-xl font-bold text-indigo-300"
                      />
                      <span
                        className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                          active ? 'bg-indigo-600 text-white' : 'bg-white/90 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {active ? '✓' : '+'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug min-h-[2rem]">
                      {p.name}
                    </p>
                    <p className="text-xs font-black text-indigo-600">
                      {formatVND(p.price_amount)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 mb-2">
              Nhu cầu của bạn
            </h2>
            <p className="text-xs text-slate-500 mb-3">
              Chọn tiêu chí để hệ thống đánh giá độ phù hợp.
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

        {/* AI-Assisted Decision Panel */}
        <section className="bg-gradient-to-br from-indigo-50 via-white to-violet-50 rounded-2xl border border-indigo-200 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[11px] font-bold">
                Hỗ trợ quyết định AI (Rule-based Demo)
              </span>
              {budgetLimit !== null && (
                <span className="text-xs font-medium text-indigo-700">
                  Ngân sách đang áp dụng: {formatVND(String(budgetLimit))}
                </span>
              )}
            </div>
            {rows.length >= 2 && (
              <button
                type="button"
                onClick={handleCopySummary}
                className="px-3 py-1.5 rounded-xl bg-white border border-indigo-200 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition"
              >
                Sao chép tóm tắt quyết định
              </button>
            )}
          </div>

          {rows.length < 2 ? (
            <p className="text-sm text-slate-600">
              Vui lòng chọn ít nhất <strong>2 sản phẩm</strong> ở phía trên để xem phân tích so sánh và đánh đổi.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div className="bg-white rounded-xl p-4 border border-indigo-100">
                <p className="text-xs font-bold uppercase text-indigo-600">
                  1. Phù hợp yêu cầu nhất
                </p>
                <p className="font-bold text-slate-900 mt-1">
                  {decision.bestForRequirements?.productName}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  {decision.bestForRequirements?.reason}
                </p>
              </div>

              <div className="bg-white rounded-xl p-4 border border-emerald-100">
                <p className="text-xs font-bold uppercase text-emerald-600">
                  2. Phù hợp ngân sách nhất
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

              <div className="bg-white rounded-xl p-4 border border-slate-200 md:col-span-1">
                <p className="text-xs font-bold uppercase text-slate-600">
                  4. Thông tin còn thiếu
                </p>
                {decision.missingInformation.length === 0 ? (
                  <p className="text-xs text-emerald-600 mt-1">
                    Các sản phẩm đều có thông tin cơ bản và bằng chứng video.
                  </p>
                ) : (
                  <ul className="mt-1 space-y-1 text-xs text-slate-600 list-disc pl-4">
                    {decision.missingInformation.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white rounded-xl p-4 border border-indigo-100 md:col-span-2">
                <p className="text-xs font-bold uppercase text-indigo-600">
                  5. Lý do đề xuất
                </p>
                <ul className="mt-1 space-y-1 text-xs text-slate-600 list-disc pl-4">
                  {decision.recommendationReasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Multi-axis Visual Score Comparison */}
          {rows.length >= 2 && (
            <div className="mt-5 pt-5 border-t border-indigo-100 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {rows.map((r) => {
                const reqPct =
                  requirements.length > 0
                    ? Math.round((r.matchedRequirements.length / requirements.length) * 100)
                    : r.product.in_stock
                    ? 60
                    : 20;
                const specPct = Math.min(100, r.specsSummary.length * 25);
                const evPct = Math.min(100, r.evidenceMarkers.length * 35);
                const budgetPct =
                  r.isWithinBudget === true ? 100 : r.isWithinBudget === false ? 35 : 70;
                return (
                  <div key={r.product.id} className="bg-white rounded-xl p-3.5 border border-slate-200 space-y-2">
                    <p className="text-xs font-bold text-slate-900 truncate">{r.product.name}</p>
                    {[
                      { label: 'Độ khớp nhu cầu', pct: reqPct, color: 'bg-indigo-600' },
                      { label: 'Mức độ hợp ngân sách', pct: budgetPct, color: 'bg-emerald-500' },
                      { label: 'Độ đầy đủ thông số', pct: specPct, color: 'bg-violet-500' },
                      { label: 'Bằng chứng video', pct: evPct, color: 'bg-amber-500' },
                    ].map((bar) => (
                      <div key={bar.label} className="space-y-0.5">
                        <div className="flex justify-between text-[10px] text-slate-600">
                          <span>{bar.label}</span>
                          <span className="font-mono font-semibold">{bar.pct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${bar.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Comparison Table */}
        {rows.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="p-4 text-xs font-bold uppercase text-slate-500 w-44">
                      Tiêu chí so sánh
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
                            onClick={() => toggleComparisonProduct(r.product.id)}
                            className="text-xs text-slate-400 hover:text-rose-600"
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
                    <td className="p-4 font-semibold text-slate-700">Thương hiệu</td>
                    {rows.map((r) => (
                      <td key={r.product.id} className="p-4 text-xs text-slate-700">
                        {r.brand}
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
                  <tr>
                    <td className="p-4 font-semibold text-slate-700">Phù hợp ngân sách</td>
                    {rows.map((r) => (
                      <td key={r.product.id} className="p-4 text-xs">
                        <span
                          className={`font-medium ${
                            r.isWithinBudget === true
                              ? 'text-emerald-600'
                              : r.isWithinBudget === false
                              ? 'text-amber-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {r.budgetFitLabel}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-slate-700 align-top">Thông số kỹ thuật</td>
                    {rows.map((r) => (
                      <td key={r.product.id} className="p-4 text-xs text-slate-600 align-top">
                        {r.specsSummary.length === 0 ? (
                          <span className="text-slate-400 italic">Chưa có thông tin</span>
                        ) : (
                          <ul className="space-y-1">
                            {r.specsSummary.map((s) => (
                              <li key={s.key}>
                                <span className="font-medium text-slate-800">{s.key}:</span> {s.value}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-slate-700 align-top">Bằng chứng Video</td>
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
                            disabled={!r.product.in_stock || addingId === r.product.id}
                            onClick={() => handleAddToCart(r.product.id, r.product.name)}
                            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition"
                          >
                            {addingId === r.product.id ? 'Đang thêm...' : 'Thêm vào giỏ'}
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
