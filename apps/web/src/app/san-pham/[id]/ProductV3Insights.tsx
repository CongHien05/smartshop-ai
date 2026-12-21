'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ProductDetail } from '@/lib/types';
import {
  getUserPreferences,
  toggleComparisonProduct,
  subscribeRecommendationState,
} from '@/lib/recommendation-demo-engine';
import {
  LOCAL_PREFS_EVENT,
  readScopedLocalState,
  toggleScopedComparison,
} from '@/lib/local-preferences';
import { useAuth } from '@/components/auth/AuthProvider';
import { filterRealProductIds } from '@/lib/catalog-helpers';
import { DEMO_MODE } from '@/lib/mocks';
import {
  getEvidenceForProduct,
  formatTimestampMmSs,
  EVIDENCE_SOURCE_LABELS,
} from '@/lib/v3-fixtures';
import { formatVND } from '@/lib/utils';
import { useToast } from '@/components/ui/Toast';

export default function ProductV3Insights({ product }: { product: ProductDetail }) {
  const { profile } = useAuth();
  const ownerScope = profile?.id ?? 'guest';
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [budgetLimit, setBudgetLimit] = useState<number | null>(null);
  const { addToast } = useToast();

  useEffect(() => {
    const sync = () => {
      const prefs = getUserPreferences();
      const local = readScopedLocalState(ownerScope);
      const merged = Array.from(new Set([...local.comparisonIds, ...prefs.savedComparisonIds]));
      const cleaned = DEMO_MODE ? merged : filterRealProductIds(merged);
      setSavedIds(cleaned.slice(0, 4));
      setBudgetLimit(prefs.budgetLimitVnd);
    };
    const timer = setTimeout(sync, 0);
    const unsub = subscribeRecommendationState(sync);
    window.addEventListener(LOCAL_PREFS_EVENT, sync);
    return () => {
      clearTimeout(timer);
      unsub();
      window.removeEventListener(LOCAL_PREFS_EVENT, sync);
    };
  }, [ownerScope]);

  const isSavedForCompare = savedIds.includes(product.id);
  const evidenceMarkers = DEMO_MODE ? getEvidenceForProduct(product.id) : [];
  const price = Number(product.price_amount);

  const handleToggleCompare = () => {
    const scoped = toggleScopedComparison(ownerScope, product.id);
    if (!scoped.limitReached) {
      toggleComparisonProduct(product.id);
    }
    if (scoped.limitReached) {
      addToast('Đã đạt tối đa 4 sản phẩm trong danh sách so sánh.', 'warning');
      return;
    }
    addToast(
      scoped.added
        ? `Đã thêm "${product.name}" vào danh sách so sánh.`
        : `Đã bỏ "${product.name}" khỏi danh sách so sánh.`,
      'info'
    );
  };

  return (
    <div className="space-y-4 mt-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleToggleCompare}
          className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
            isSavedForCompare
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
          }`}
        >
          {isSavedForCompare ? '✓ Đã lưu để so sánh' : '+ Thêm vào so sánh'}
        </button>

        <Link
          href="/so-sanh"
          className="inline-flex min-h-10 items-center px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 transition"
        >
          Mở So sánh ({savedIds.length}) →
        </Link>

        {budgetLimit !== null && (
          <Link
            href="/ngan-sach"
            className={`inline-flex min-h-9 items-center px-3 py-1.5 rounded-xl text-xs font-semibold ${
              price <= budgetLimit
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}
          >
            {price <= budgetLimit
              ? `✓ Phù hợp ngân sách (≤ ${formatVND(String(budgetLimit))})`
              : `Vượt ngân sách (${formatVND(String(budgetLimit))})`}
          </Link>
        )}
      </div>

      {DEMO_MODE && evidenceMarkers.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Bằng chứng Video liên quan ({evidenceMarkers.length})
            </h3>
            <span className="text-[11px] text-slate-400">Nhấn mốc để mở đúng đoạn video</span>
          </div>
          <div className="space-y-2">
            {evidenceMarkers.map((m) => (
              <Link
                key={m.id}
                href={`/video/${m.videoId}?t=${m.timestampSeconds}`}
                className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-100 hover:border-indigo-200 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-mono text-[11px] font-bold">
                      {formatTimestampMmSs(m.timestampSeconds)}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {m.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">{m.description}</p>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 shrink-0">
                  {EVIDENCE_SOURCE_LABELS[m.sourceType]}
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
