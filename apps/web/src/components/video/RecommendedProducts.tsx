'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  getPersonalizationConsent,
  setPersonalizationConsent,
  clearRecommendationSignals,
  getRecommendedProducts,
  getTrackedSignalCount,
  subscribeRecommendationState,
  type RecommendedProductItem,
} from '@/lib/recommendation-demo-engine';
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
  const [expandedReasonId, setExpandedReasonId] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setConsent(getPersonalizationConsent());
      setItems(getRecommendedProducts(limit));
      setSignalCount(getTrackedSignalCount());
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
              ? `Đang cá nhân hóa trong phiên (${signalCount} tín hiệu video)`
              : 'Chưa bật cá nhân hóa — chỉ hiển thị gợi ý phổ biến'}
          </p>
        </div>

        {/* Consent Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={consent}
          onClick={handleToggleConsent}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
            consent ? 'bg-indigo-600' : isDark ? 'bg-white/20' : 'bg-slate-200'
          }`}
          title="Bật/tắt gợi ý theo video đã xem"
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
              consent ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Privacy Notice / Opt-in Banner */}
      {!consent ? (
        <div
          className={`mb-3 rounded-xl p-2.5 text-[11px] leading-relaxed ${
            isDark
              ? 'bg-indigo-500/15 border border-indigo-400/30 text-indigo-100'
              : 'bg-indigo-50 border border-indigo-100 text-indigo-800'
          }`}
        >
          <p className="font-medium">Quyền riêng tư của bạn:</p>
          <p className="mt-0.5 opacity-90">
            Bật công tắc để AI gợi ý sản phẩm dựa trên video bạn xem trong phiên này (chỉ lưu tạm trong bộ nhớ, không theo dõi thiết bị).
          </p>
          <button
            onClick={handleToggleConsent}
            className="mt-2 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition"
          >
            Đồng ý &amp; Bật gợi ý
          </button>
        </div>
      ) : (
        <div className="mb-3 flex items-center justify-between text-[11px]">
          <span className={isDark ? 'text-emerald-300' : 'text-emerald-700'}>
            ✓ Đã bật gợi ý theo ngữ cảnh video (Demo)
          </span>
          {signalCount > 0 && (
            <button
              onClick={handleClear}
              className={`underline hover:no-underline ${
                isDark ? 'text-white/60 hover:text-white' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Xóa tín hiệu
            </button>
          )}
        </div>
      )}

      {/* Product List */}
      <div className={variant === 'ai-page' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-2.5'}>
        {items.map(({ product, score, reason, matchedCategory }) => {
          const isExpanded = expandedReasonId === product.id;
          return (
            <div
              key={product.id}
              className={`rounded-xl p-2.5 transition border ${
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
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className={`text-xs font-bold ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}>
                      {formatVND(product.price_amount)}
                    </span>
                    {matchedCategory && (
                      <span className={`text-[10px] truncate ${isDark ? 'text-white/50' : 'text-slate-400'}`}>
                        · {matchedCategory}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedReasonId(isExpanded ? null : product.id)}
                  title="Tại sao gợi ý sản phẩm này?"
                  aria-label="Giải thích gợi ý"
                  className={`p-1.5 rounded-lg text-[11px] shrink-0 transition ${
                    isDark
                      ? 'bg-white/10 hover:bg-white/20 text-white/70'
                      : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-500'
                  }`}
                >
                  ?
                </button>
              </div>

              {/* Transparent explanation */}
              {(isExpanded || variant === 'ai-page') && (
                <p
                  className={`mt-2 text-[11px] leading-snug px-2 py-1.5 rounded-lg ${
                    isDark ? 'bg-black/30 text-white/75' : 'bg-white border border-slate-100 text-slate-600'
                  }`}
                >
                  💡 {reason}{' '}
                  <span className="opacity-60">(Độ phù hợp: {Math.round(score * 100)}%)</span>
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
