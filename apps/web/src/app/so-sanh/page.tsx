'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useAuth } from '@/components/auth/AuthProvider';
import { addProductToCart } from '@/lib/api/commerce';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { webApi } from '@/lib/api/client';
import type { Category, Page, ProductCard, ProductDetail, Shop, ShopDetail } from '@/lib/types';
import { sameProductType } from '../../../../shared/shopping-tools';
import { displayCatalogLabel } from '../../../../shared/defense-catalog';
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
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [budgetLimit, setBudgetLimit] = useState<number | null>(null);
  const [requirements, setRequirements] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const { addToast } = useToast();
  const { profile } = useAuth();
  const [query, setQuery] = useState('');
  const [details, setDetails] = useState<ProductDetail[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [detailStatus, setDetailStatus] = useState<{ key: string; count: number }>();
  const selectionKey = selectedIds.join(',');
  const { data: categories } = useBusinessQuery<Page<Category>>('/categories?limit=50');
  const catalogue = useBusinessQuery<Page<ProductCard>>(`/products?limit=24${query ? '&q=' + encodeURIComponent(query) : ''}`);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchTerm.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    if (!selectionKey) return;
    const controller = new AbortController();
    const signal = controller.signal;
    async function loadSelection() {
      const results = await Promise.all(selectionKey.split(',').map(id =>
        webApi.request<ProductDetail>(`/products/${encodeURIComponent(id)}`, { signal })
      ));
      if (signal.aborted) return;
      const available = results.flatMap(result => result.ok ? [result.data] : []);
      setDetails(available);
      setDetailStatus({ key: selectionKey, count: available.length });
      const shopIds = [...new Set(available.map(product => product.shop_id))];
      const responses = await Promise.all(shopIds.map(id =>
        webApi.request<ShopDetail>(`/shops/${encodeURIComponent(id)}?limit=1`, { signal })
      ));
      if (!signal.aborted) setShops(responses.flatMap(result => result.ok
        ? [{ ...result.data.shop, name: displayCatalogLabel(result.data.shop.name) }] : []));
    }
    void loadSelection();
    return () => controller.abort();
  }, [selectionKey]);

  const visibleProducts = useMemo(() => {
    const cards = new Map((catalogue.data?.items ?? []).map(card => [card.id, card]));
    for (const item of details) if (selectedIds.includes(item.id)) cards.set(item.id, item);
    return [...cards.values()].sort((a, b) =>
      Number(selectedIds.includes(b.id)) - Number(selectedIds.includes(a.id)) ||
      Number(Boolean(b.thumbnail_url) && b.in_stock) - Number(Boolean(a.thumbnail_url) && a.in_stock)
    );
  }, [catalogue.data, details, selectedIds]);

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      setSelectedIds(prefs.savedComparisonIds.filter(id => !id.startsWith('prod-')));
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
        catalog: {
          products: details,
          categories: (categories?.items ?? []).map(category => ({
            ...category, name: displayCatalogLabel(category.name),
          })),
          shops,
        },
      }),
    [selectedIds, budgetLimit, requirements, details, categories, shops]
  );

  const sameType = rows.length === 1 || (rows.length > 1 && rows.every(row => sameProductType(rows[0].product, row.product)));
  const specKeys = [...new Set(rows.flatMap(row => row.specsSummary.map(spec => spec.key)))];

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
    if (addingId) return;
    setAddingId(productId);
    try {
      await addProductToCart(productId, 1);
      addToast(`Đã thêm "${name}" vào giỏ hàng.`, 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Không thể thêm vào giỏ hàng.', 'error');
    } finally {
      setAddingId(null);
    }
  };

  const handleCopySummary = () => {
    if (rows.length < 2) return;
    const lines = [
      `[SmartShop AI — Tóm tắt so sánh ${rows.length} sản phẩm]`,
      ...rows.map((r) => `- ${r.product.name}: ${formatVND(r.product.price_amount)} (${r.shopName})`),
      `1. Khớp tiêu chí đã chọn: ${decision.bestForRequirements?.productName ?? 'Chưa xác định'}`,
      `2. Giá thấp nhất: ${decision.bestForBudget?.productName ?? 'Chưa xác định'}`,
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
              So sánh giá, tình trạng còn hàng và thông số công bố của các sản phẩm bạn đã chọn.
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
            {catalogue.loading && <p role="status" className="mb-2 text-xs text-slate-500">Đang tải sản phẩm…</p>}
            {catalogue.error && <p role="alert" className="mb-2 text-xs text-rose-700">{catalogue.error} <button onClick={catalogue.refresh} className="underline">Thử lại</button></p>}
            {!catalogue.loading && !catalogue.error && visibleProducts.length === 0 && <p className="text-sm text-slate-600">Không có sản phẩm phù hợp.</p>}
            {selectedIds.length > 0 && detailStatus?.key === selectionKey && detailStatus.count < selectedIds.length && (
              <p role="status" className="mb-2 text-xs text-slate-600">Một số sản phẩm đã chọn chưa tải được hoặc đã ngừng bán.</p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {visibleProducts.map((p) => {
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
                Phân tích theo tiêu chí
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

          {selectedIds.length > 0 && detailStatus?.key !== selectionKey ? (
            <p role="status" className="text-sm text-slate-600">Đang tải sản phẩm đã chọn…</p>
          ) : rows.length < 2 ? (
            <p className="text-sm text-slate-600">
              Vui lòng chọn ít nhất <strong>2 sản phẩm</strong> ở phía trên để xem phân tích so sánh và đánh đổi.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div className="bg-white rounded-xl p-4 border border-indigo-100">
                <p className="text-xs font-bold uppercase text-indigo-600">
                  1. Khớp tiêu chí đã chọn
                </p>
                <p className="font-bold text-slate-900 mt-1">
                  {decision.bestForRequirements?.productName ?? 'Chưa xác định'}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  {decision.bestForRequirements?.reason ?? (requirements.length ? 'Chưa có thông tin khớp tiêu chí.' : 'Chọn tiêu chí để xem sản phẩm phù hợp.')}
                </p>
              </div>

              <div className="bg-white rounded-xl p-4 border border-emerald-100">
                <p className="text-xs font-bold uppercase text-emerald-600">
                  {budgetLimit === null ? '2. Giá thấp nhất' : '2. Giá thấp nhất'}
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
              {rows.map(r => (
                <div key={r.product.id} className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs">
                  <p className="font-bold text-slate-900">{r.product.name}</p>
                  <p>Nhu cầu xác nhận: {requirements.length ? `${r.matchedRequirements.length}/${requirements.length}` : 'Chưa chọn'}</p>
                  <p>{r.budgetFitLabel}</p>
                  <p>Thông số công bố: {r.specsSummary.length || 'Chưa có thông tin'}</p>
                  <p>Chưa có bằng chứng kiểm chứng</p>
                </div>
              ))}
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
                    <td className="p-4 font-semibold text-slate-700">Giá bán</td>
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
                        {!sameType ? <span className="text-slate-500">Khác loại sản phẩm; xem thông số chi tiết riêng.</span> : specKeys.length ? (
                          <ul className="space-y-1">
                            {specKeys.map(key => <li key={key}><strong>{key}:</strong> {r.specsSummary.find(spec => spec.key === key)?.value ?? 'Chưa có thông tin'}</li>)}
                          </ul>
                        ) : <span className="text-slate-400 italic">Chưa có thông tin</span>}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-semibold text-slate-700 align-top">Bằng chứng video</td>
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
                          {profile?.roles.includes('customer') ? <button
                            type="button"
                            disabled={!r.product.in_stock || addingId !== null}
                            onClick={() => handleAddToCart(r.product.id, r.product.name)}
                            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition"
                          >
                            {addingId === r.product.id ? 'Đang thêm...' : 'Thêm vào giỏ'}
                          </button> : <Link href="/dang-nhap" className="text-xs text-indigo-700 hover:underline">Đăng nhập để thêm vào giỏ</Link>}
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
