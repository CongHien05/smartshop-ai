'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  CLAIM_SOURCE_LABELS,
  CLAIM_STATUS_META,
  type TrustLensClaim,
  type ClaimVerificationStatus,
} from '@/lib/trustlens-claims';
import { formatTimestampMmSs } from '@/lib/v3-fixtures';

interface TrustLensPanelProps {
  claims: TrustLensClaim[];
  activeClaimId?: string | null;
  onSelectClaim: (claim: TrustLensClaim) => void;
  dark?: boolean;
}

export default function TrustLensPanel({
  claims,
  activeClaimId,
  onSelectClaim,
  dark = false,
}: TrustLensPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ClaimVerificationStatus>('all');

  const filtered =
    statusFilter === 'all'
      ? claims
      : claims.filter((c) => c.verificationStatus === statusFilter);

  const supportedCount = claims.filter((c) => c.verificationStatus === 'supported').length;
  const contradictedCount = claims.filter((c) => c.verificationStatus === 'contradicted').length;

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-indigo-600 text-white text-[10px] font-bold">
              TL
            </span>
            <h3 className={`text-xs font-bold uppercase tracking-wide ${dark ? 'text-white' : 'text-slate-900'}`}>
              TrustLens — Kiểm chứng tuyên bố ({claims.length})
            </h3>
          </div>
          <p className={`text-[11px] mt-1 ${dark ? 'text-white/60' : 'text-slate-500'}`}>
            {supportedCount} được chứng minh · {contradictedCount} mâu thuẫn · Nhấn mốc để tua đúng đoạn video
          </p>
        </div>
      </div>

      {/* Filter pills */}
      {claims.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'supported', label: 'Được chứng minh' },
              { id: 'contradicted', label: 'Mâu thuẫn' },
              { id: 'insufficient', label: 'Chưa đủ bằng chứng' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition ${
                statusFilter === tab.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : dark
                  ? 'bg-white/5 text-white/70 border-white/10 hover:bg-white/10'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Claims list */}
      {filtered.length === 0 ? (
        <div
          className={`rounded-xl border p-4 text-center text-xs ${
            dark
              ? 'bg-white/5 border-white/10 text-white/70'
              : 'bg-slate-50 border-slate-200 text-slate-500'
          }`}
        >
          Chưa có tuyên bố nào khớp bộ lọc. Việc thiếu bằng chứng không đồng nghĩa sản phẩm sai phạm.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((claim) => {
            const meta = CLAIM_STATUS_META[claim.verificationStatus];
            const isActive = activeClaimId === claim.id;

            return (
              <div
                key={claim.id}
                className={`rounded-xl p-3 border transition ${
                  isActive
                    ? dark
                      ? 'bg-indigo-600/25 border-indigo-400'
                      : 'bg-indigo-50 border-indigo-400 shadow-xs'
                    : dark
                    ? 'bg-white/5 border-white/10 hover:bg-white/10'
                    : 'bg-white border-slate-200 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onSelectClaim(claim)}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-[11px] font-bold transition"
                  >
                    <span>▶ {formatTimestampMmSs(claim.timestampSeconds)}</span>
                  </button>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectClaim(claim)}
                  className="mt-2 text-left w-full"
                >
                  <p className={`text-xs font-semibold leading-snug ${dark ? 'text-white' : 'text-slate-900'}`}>
                    “{claim.claimText}”
                  </p>
                </button>

                <p className={`mt-1.5 text-[11px] leading-relaxed ${dark ? 'text-white/75' : 'text-slate-600'}`}>
                  {claim.evidenceSummary}
                </p>

                <div className="mt-2 pt-2 border-t border-current/10 flex items-center justify-between gap-2 text-[10px]">
                  <span className={dark ? 'text-white/60' : 'text-slate-500'}>
                    Nguồn: <strong>{CLAIM_SOURCE_LABELS[claim.sourceType]}</strong>
                  </span>
                  <Link
                    href={`/san-pham/${claim.productId}`}
                    className={`font-semibold hover:underline ${dark ? 'text-indigo-300' : 'text-indigo-600'}`}
                  >
                    Xem sản phẩm →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
