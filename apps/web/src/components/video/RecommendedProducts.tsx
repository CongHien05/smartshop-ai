'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  getPersonalizationConsent,
  setPersonalizationConsent,
  clearRecommendationSignals,
  getRecommendedProducts,
  getTrackedSignalCount,
  getTrackedSignals,
  removeVideoSignal,
  getUserPreferences,
  togglePreferredCategory,
  removePreferredCategory,
  setFairFeedControls,
  resetFairFeedControls,
  DEFAULT_FAIRFEED_CONTROLS,
  subscribeRecommendationState,
  type RecommendedProductItem,
  type VideoSignal,
  type FairFeedControls,
} from '@/lib/recommendation-demo-engine';
import { MOCK_CATEGORIES } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';

interface RecommendedProductsProps {
  limit?: number;
  variant?: 'panel' | 'compact' | 'ai-page';
  title?: string;
}

export default function RecommendedProducts({
  limit = 4,
  variant = 'panel',
  title = 'Sản phẩm dành cho bạn',
}: RecommendedProductsProps) {
  const [consent, setConsent] = useState(false);
  const [items, setItems] = useState<RecommendedProductItem[]>([]);
  const [signalCount, setSignalCount] = useState(0);
  const [signals, setSignals] = useState<VideoSignal[]>([]);
  const [preferredCatIds, setPreferredCatIds] = useState<string[]>([]);
  const [budgetLimit, setBudgetLimit] = useState<number | null>(null);
  const [expandedReasonId, setExpandedReasonId] = useState<string | null>(null);
  const [editingInterests, setEditingInterests] = useState(false);
  const [inspectSignals, setInspectSignals] = useState(false);
  const [fairFeedOpen, setFairFeedOpen] = useState(false);
  const [fairFeed, setFairFeed] = useState<FairFeedControls>(DEFAULT_FAIRFEED_CONTROLS);
  const [lastChangedControl, setLastChangedControl] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      setConsent(getPersonalizationConsent());
      setItems(getRecommendedProducts(limit));
      setSignalCount(getTrackedSignalCount());
      setSignals(getTrackedSignals());
      setPreferredCatIds(prefs.preferredCategoryIds);
      setBudgetLimit(prefs.budgetLimitVnd);
      setFairFeed(prefs.fairFeed);
    };
    sync();
    return subscribeRecommendationState(sync);
  }, [limit]);

  const handleToggleConsent = () => {
    setPersonalizationConsent(!consent);
  };

  const handleClear = () => {
    clearRecommendationSignals();
  };

  const isDark = variant === 'panel' || variant === 'compact';

  return (
    <div
      className={
        isDark
          ? 'rounded-2xl bg-slate-900/90 border border-white/10 p-4 text-white'
          : 'rounded-2xl bg-white border border-slate-200 p-5 text-slate-900 shadow-sm'
      }
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex w-2 h-2 rounded-full bg-indigo-500" />
            <h3 className="text-sm font-bold">{title}</h3>
          </div>
          <p className={`text-[11px] mt-0.5 ${isDark ? 'text-white/60' : 'text-slate-500'}`}>
            {consent
              ? `Cá nhân hóa đang bật (${signalCount} tín hiệu video)`
              : 'Chưa bật cá nhân hóa hành vi — dùng gợi ý mặc định / sở thích đã chọn'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={consent}
          onClick={handleToggleConsent}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
            consent ? 'bg-indigo-600' : isDark ? 'bg-white/20' : 'bg-slate-200'
          }`}
          title="Bật/tắt cá nhân hóa theo hành vi xem video"
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
              consent ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Consent & Controls */}
      {!consent ? (
        <div
          className={`mb-3 rounded-xl p-2.5 text-[11px] leading-relaxed ${
            isDark
              ? 'bg-indigo-500/15 border border-indigo-400/30 text-indigo-100'
              : 'bg-indigo-50 border border-indigo-100 text-indigo-800'
          }`}
        >
          <p className="font-semibold">Quyền riêng tư (Opt-in):</p>
          <p className="mt-0.5 opacity-90">
            Bật để AI xếp hạng sản phẩm dựa trên tương tác video trong phiên (chỉ lưu tạm trong bộ nhớ, có thể xóa bất kỳ lúc nào).
          </p>
          <button
            onClick={handleToggleConsent}
            className="mt-2 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition"
          >
            Đồng ý &amp; Bật cá nhân hóa
          </button>
        </div>
      ) : (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className={isDark ? 'text-emerald-300' : 'text-emerald-700'}>
            ✓ Đã bật cá nhân hóa (Demo)
          </span>
          <div className="flex items-center gap-3">
            {signalCount > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setInspectSignals(!inspectSignals)}
                  className={`underline hover:no-underline ${
                    isDark ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-600 hover:text-indigo-700'
                  }`}
                >
                  {inspectSignals ? 'Ẩn nhật ký' : `Xem tín hiệu (${signalCount})`}
                </button>
                <button
                  onClick={handleClear}
                  className={`underline hover:no-underline ${
                    isDark ? 'text-white/70 hover:text-white' : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  Xóa tất cả
                </button>
              </>
            )}
            <button
              onClick={handleToggleConsent}
              className={`underline hover:no-underline ${
                isDark ? 'text-white/60 hover:text-white' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Chuyển về mặc định
            </button>
          </div>
        </div>
      )}

      {/* Session Signal Inspector */}
      {consent && inspectSignals && signals.length > 0 && (
        <div
          className={`mb-3 rounded-xl p-2.5 border text-[11px] space-y-1.5 ${
            isDark ? 'bg-black/30 border-white/10 text-white/80' : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <p className="font-semibold text-[10px] uppercase tracking-wider opacity-70">
            Nhật ký tín hiệu trong phiên (chỉ lưu tạm)
          </p>
          {signals.map((s) => (
            <div key={s.videoId} className="flex items-center justify-between gap-2">
              <span className="truncate">
                Video <span className="font-mono">{s.videoId}</span> · {Math.round(s.watchSeconds)}s
                {s.completed ? ' · Xem hết' : ''}
                {s.liked ? ' · Đã thích' : ''}
                {s.productClickedIds.length > 0 ? ` · ${s.productClickedIds.length} click SP` : ''}
              </span>
              <button
                type="button"
                onClick={() => removeVideoSignal(s.videoId)}
                className="text-rose-400 hover:text-rose-300 font-semibold shrink-0"
                title="Xóa tín hiệu video này"
              >
                Xóa
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Explicit Preferences & Budget Summary */}
      <div className={`mb-3 rounded-xl p-2.5 border text-[11px] ${
        isDark ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-100'
      }`}>
        <div className="flex items-center justify-between gap-2">
          <span className={`font-semibold ${isDark ? 'text-white/80' : 'text-slate-700'}`}>
            Sở thích &amp; Ngân sách
          </span>
          <button
            type="button"
            onClick={() => setEditingInterests(!editingInterests)}
            className={`font-medium underline hover:no-underline ${
              isDark ? 'text-indigo-300' : 'text-indigo-600'
            }`}
          >
            {editingInterests ? 'Xong' : 'Chỉnh sửa sở thích'}
          </button>
        </div>

        {/* Active tags */}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {preferredCatIds.map((catId) => {
            const cat = MOCK_CATEGORIES.find((c) => c.id === catId);
            if (!cat) return null;
            return (
              <span
                key={catId}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                  isDark ? 'bg-indigo-500/25 text-indigo-200' : 'bg-indigo-100 text-indigo-700'
                }`}
              >
                {cat.name}
                <button
                  type="button"
                  onClick={() => removePreferredCategory(catId)}
                  aria-label={`Xóa sở thích ${cat.name}`}
                  className="hover:opacity-75 font-bold"
                >
                  ×
                </button>
              </span>
            );
          })}
          {budgetLimit !== null && (
            <Link
              href="/ngan-sach"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                isDark ? 'bg-emerald-500/20 text-emerald-200' : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              Ngân sách: ≤ {formatVND(String(budgetLimit))}
            </Link>
          )}
          {preferredCatIds.length === 0 && budgetLimit === null && (
            <span className={isDark ? 'text-white/50' : 'text-slate-400'}>
              Chưa chọn danh mục ưu tiên.
            </span>
          )}
        </div>

        {/* Category editor */}
        {editingInterests && (
          <div className="mt-2.5 pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
            {MOCK_CATEGORIES.map((cat) => {
              const selected = preferredCatIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => togglePreferredCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition border ${
                    selected
                      ? 'bg-indigo-600 text-white border-indigo-500'
                      : isDark
                      ? 'bg-white/5 text-white/70 border-white/10 hover:bg-white/10'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {selected ? '✓ ' : '+ '}
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}

        {/* FairFeed Controls Toggle */}
        <div className="mt-2.5 pt-2 border-t border-current/10 flex items-center justify-between">
          <span className={`font-semibold ${isDark ? 'text-white/80' : 'text-slate-700'}`}>
            FairFeed — Điều chỉnh thuật toán
          </span>
          <button
            type="button"
            onClick={() => setFairFeedOpen(!fairFeedOpen)}
            className={`font-medium underline hover:no-underline ${
              isDark ? 'text-indigo-300' : 'text-indigo-600'
            }`}
          >
            {fairFeedOpen ? 'Thu gọn' : 'Mở thanh điều chỉnh'}
          </button>
        </div>

        {fairFeedOpen && (
          <div className="mt-2.5 space-y-2">
            {(
              [
                { key: 'personalRelevance', label: 'Độ liên quan cá nhân' },
                { key: 'priceSuitability', label: 'Phù hợp giá / ngân sách' },
                { key: 'discoveryDiversity', label: 'Khám phá / Đa dạng' },
                { key: 'evidenceQuality', label: 'Chất lượng bằng chứng TrustLens' },
                { key: 'repetitionAvoidance', label: 'Tránh lặp danh mục' },
              ] as const
            ).map((ctrl) => (
              <div key={ctrl.key} className="space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className={isDark ? 'text-white/75' : 'text-slate-600'}>{ctrl.label}</span>
                  <span className="font-mono font-bold text-indigo-400">
                    {fairFeed[ctrl.key].toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.2}
                  value={fairFeed[ctrl.key]}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setFairFeedControls({ [ctrl.key]: val });
                    setLastChangedControl(`${ctrl.label}: ${val.toFixed(1)}x`);
                  }}
                  className="w-full accent-indigo-500 cursor-pointer h-1.5"
                />
              </div>
            ))}
            <div className="flex items-center justify-between pt-1">
              {lastChangedControl ? (
                <span className="text-[10px] text-emerald-400">
                  Đã cập nhật thứ hạng ({lastChangedControl})
                </span>
              ) : (
                <span className="text-[10px] opacity-60">Kéo thanh để xếp hạng lại</span>
              )}
              <button
                type="button"
                onClick={() => {
                  resetFairFeedControls();
                  setLastChangedControl(null);
                }}
                className="text-[10px] underline opacity-80 hover:opacity-100"
              >
                Mặc định
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Product List */}
      <div className={variant === 'ai-page' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-2.5'}>
        {items.map((item) => {
          const { product, score, rawScore, reason, matchedCategory, contributions, budgetStatus, missingInfo } = item;
          const isExpanded = expandedReasonId === product.id;
          return (
            <div
              key={product.id}
              className={`rounded-xl p-3 transition border ${
                isDark
                  ? 'bg-white/5 border-white/10 hover:bg-white/10'
                  : 'bg-slate-50 border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/40'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Link
                  href={`/san-pham/${product.id}`}
                  className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 font-black text-base ${
                    isDark ? 'bg-indigo-500/30 text-indigo-200' : 'bg-indigo-100 text-indigo-500'
                  }`}
                >
                  {product.name.charAt(0)}
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/san-pham/${product.id}`}
                    className={`text-xs font-semibold line-clamp-1 hover:underline ${
                      isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {product.name}
                  </Link>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className={`text-xs font-bold ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}>
                      {formatVND(product.price_amount)}
                    </span>
                    {matchedCategory && (
                      <span className={`text-[10px] truncate ${isDark ? 'text-white/50' : 'text-slate-400'}`}>
                        · {matchedCategory}
                      </span>
                    )}
                    {budgetStatus === 'within' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-500 font-medium">
                        Trong ngân sách
                      </span>
                    )}
                    {budgetStatus === 'over' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 font-medium">
                        Vượt ngân sách
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Expandable Explainable Panel Trigger */}
              <div className="mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedReasonId(isExpanded ? null : product.id)}
                  aria-expanded={isExpanded}
                  className={`text-[11px] font-medium underline hover:no-underline ${
                    isDark ? 'text-indigo-300' : 'text-indigo-600'
                  }`}
                >
                  {isExpanded ? 'Ẩn giải thích' : 'Tại sao tôi thấy sản phẩm này?'}
                </button>
                <span className={`text-[10px] font-mono ${isDark ? 'text-white/50' : 'text-slate-400'}`}>
                  Điểm: {rawScore} ({Math.round(score * 100)}%)
                </span>
              </div>

              {/* Explainable Breakdown */}
              {(isExpanded || variant === 'ai-page') && (
                <div
                  className={`mt-2 text-[11px] leading-snug p-2.5 rounded-lg space-y-2 ${
                    isDark ? 'bg-black/35 text-white/80' : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  <p className="font-medium">{reason}</p>

                  {/* Feature contributions */}
                  <div className="space-y-1 pt-1 border-t border-current/10">
                    <p className="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
                      Đóng góp điểm xếp hạng (Heuristic)
                    </p>
                    {contributions.map((c) => (
                      <div key={c.key} className="flex items-center justify-between gap-2">
                        <span className="truncate">{c.label}</span>
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            c.points >= 0 ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {c.points >= 0 ? `+${c.points}` : c.points}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Missing info */}
                  {missingInfo.length > 0 && (
                    <p className="text-[10px] opacity-70 pt-1 border-t border-current/10">
                      Thông tin còn thiếu: {missingInfo.join(', ')}.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
