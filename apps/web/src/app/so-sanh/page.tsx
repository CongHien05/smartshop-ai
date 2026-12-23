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
import { sameProductType, parseShoppingBudget } from '../../../../shared/shopping-tools';
import { compareDecision, matchesProductName } from '../../../../shared/compare-decision';
import { useShoppingCatalog } from '@/lib/api/use-shopping-catalog';
import { displayCatalogLabel } from '../../../../shared/defense-catalog';
import { formatVND } from '@/lib/utils';
import { buildComparisonAnalysis } from '@/lib/comparison-helper';
import { formatTimestampMmSs } from '@/lib/v3-fixtures';
import {
  getUserPreferences,
  setComparisonProductIds,
  subscribeRecommendationState,
  setBudgetConfig,
} from '@/lib/recommendation-demo-engine';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';

export default function ComparePage() {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [budgetLimit, setBudgetLimit] = useState<number | null>(null);
  const [need, setNeed] = useState('');
  const [budgetText, setBudgetText] = useState('');
  const [submitted, setSubmitted] = useState<{ key: string; need: string; budget: number | null } | null>(null);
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
  const allCatalog = useShoppingCatalog();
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
    const cards = new Map([...(allCatalog.data?.products ?? []), ...(catalogue.data?.items ?? [])].filter(card => selectedIds.includes(card.id) || matchesProductName(card.name,query)).map(card => [card.id, card]));
    for (const item of details) if (selectedIds.includes(item.id)) cards.set(item.id, item);
    return [...cards.values()].sort((a, b) =>
      Number(selectedIds.includes(b.id)) - Number(selectedIds.includes(a.id)) ||
      Number(Boolean(b.thumbnail_url) && b.in_stock) - Number(Boolean(a.thumbnail_url) && a.in_stock)
    );
  }, [catalogue.data, allCatalog.data, query, details, selectedIds]);

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      setSelectedIds(prefs.savedComparisonIds.filter(id => !id.startsWith('prod-')));
      setBudgetLimit(prefs.budgetLimitVnd);

    };
    sync();
    return subscribeRecommendationState(sync);
  }, []);

  const { rows } = useMemo(
    () =>
      buildComparisonAnalysis({
        productIds: selectedIds,
        budgetLimitVnd: budgetLimit,
        requirements: [],
        catalog: {
          products: details,
          categories: (categories?.items ?? []).map(category => ({
            ...category, name: displayCatalogLabel(category.name),
          })),
          shops,
        },
      }),
    [selectedIds, budgetLimit, details, categories, shops]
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

  const derivedBudget = budgetText.trim() ? Number(budgetText.replace(/[^\d]/g, '')) : parseShoppingBudget(need) ?? budgetLimit;
  const ready = detailStatus?.key === selectionKey && rows.length === selectedIds.length && rows.length >= 2;
  const result = submitted && submitted.key === selectionKey && submitted.need === need && submitted.budget === derivedBudget && ready
    ? compareDecision(rows.map(row => row.product), submitted.need, submitted.budget) : null;

  function runAnalysis() {
    if (!ready || (derivedBudget !== null && (!Number.isSafeInteger(derivedBudget) || derivedBudget <= 0))) return;
    setSubmitted({ key: selectionKey, need, budget: derivedBudget });
    setBudgetConfig({ budgetLimitVnd: derivedBudget });
  }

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
    if (!result) return;
    const lines = [
      'SmartShop AI — Phân tích theo quy tắc',
      result.reason, ...result.differences,
      ...result.rows.flatMap(row => [row.product.name, row.suitability, ...row.advantages, ...row.limits]),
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
            <label htmlFor="compare-need" className="text-xs font-medium text-slate-700">Bạn cần sản phẩm để làm gì?</label>
            <textarea id="compare-need" value={need} onChange={event => setNeed(event.target.value)} rows={4}
              placeholder="Ví dụ: Tôi là sinh viên IT, cần bàn phím để lập trình, ngân sách 500k"
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <label htmlFor="compare-budget" className="mt-3 block text-xs font-medium text-slate-700">Ngân sách tối đa (đồng)</label>
            <input id="compare-budget" inputMode="numeric" value={budgetText} onChange={event => setBudgetText(event.target.value.replace(/[^\d]/g,''))}
              placeholder={String(budgetLimit ?? 'Tự nhận diện từ nhu cầu')} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <button type="button" onClick={runAnalysis} disabled={!ready || derivedBudget === 0}
              className="mt-4 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">
              Phân tích và so sánh
            </button>
            <p className="mt-2 text-xs text-slate-500">Phân tích theo quy tắc từ thông tin công bố. Chưa xác nhận thông số còn thiếu.</p>
          </div>
        </section>

        <section className="bg-gradient-to-br from-indigo-50 via-white to-violet-50 rounded-2xl border border-indigo-200 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-indigo-700">Phân tích theo quy tắc</h2>
            {result && <button type="button" onClick={handleCopySummary} className="text-xs font-semibold text-indigo-700 underline">Sao chép tóm tắt</button>}
          </div>
          {!result ? <p className="mt-3 text-sm text-slate-600">Chọn 2–4 sản phẩm, nhập nhu cầu và nhấn Phân tích và so sánh.</p> : (
            <>
              <div className="mt-4 rounded-xl border border-indigo-100 bg-white p-4 space-y-1 text-sm">
                <h3 className="font-bold">Nên cân nhắc sản phẩm nào?</h3>
                <p>{result.reason}</p>
                {result.budget !== null && <p>Ngân sách: {formatVND(String(result.budget))}</p>}
                {result.differences.map(line => <p key={line}>{line}</p>)}
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {result.rows.map(row => <article key={row.product.id} className="rounded-xl bg-white border border-slate-200 p-4 space-y-2 text-sm">
                  <h3 className="font-bold">{row.product.name}</h3>
                  <p className="text-indigo-700">{row.suitability}</p>
                  <p><strong>Ngân sách:</strong> {row.withinBudget === null ? 'Chưa đặt ngân sách' : row.withinBudget ? 'Phù hợp' : 'Vượt ngân sách'}</p>
                  <p className="font-medium text-emerald-700">Ưu điểm theo thông tin công bố</p>
                  <ul className="list-disc pl-5">{row.advantages.length ? row.advantages.map(v => <li key={v}>{v}</li>) : <li>Chưa có thông tin</li>}</ul>
                  <p className="font-medium text-amber-700">Hạn chế và thông tin cần xác nhận</p>
                  <ul className="list-disc pl-5">{row.limits.length ? row.limits.map(v => <li key={v}>{v}</li>) : <li>Chưa ghi nhận từ dữ liệu hiện có.</li>}</ul>
                </article>)}
              </div>
            </>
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
                            onClick={() => handleToggleProduct(r.product.id)}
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
