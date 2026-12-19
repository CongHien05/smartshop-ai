'use client';

import React from 'react';
import {
  EVIDENCE_SOURCE_LABELS,
  formatTimestampMmSs,
  type VideoEvidenceMarker,
} from '@/lib/v3-fixtures';

interface VideoEvidencePanelProps {
  markers: VideoEvidenceMarker[];
  activeMarkerId?: string | null;
  onSelectMarker: (marker: VideoEvidenceMarker) => void;
  dark?: boolean;
}

export default function VideoEvidencePanel({
  markers,
  activeMarkerId,
  onSelectMarker,
  dark = false,
}: VideoEvidencePanelProps) {
  if (markers.length === 0) {
    return (
      <div
        className={`rounded-2xl border p-4 text-center ${
          dark
            ? 'bg-white/5 border-white/10 text-white/70'
            : 'bg-slate-50 border-slate-200 text-slate-500'
        }`}
      >
        <p className="text-xs font-medium">
          Video này chưa có mốc bằng chứng được gắn nhãn.
        </p>
        <p className="text-[11px] opacity-75 mt-1">
          Các mốc thời gian chỉ hiển thị khi được tác giả hoặc hệ thống xác minh trong dữ liệu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className={`text-xs font-bold uppercase tracking-wide ${dark ? 'text-white/80' : 'text-slate-700'}`}>
          Bằng chứng theo mốc thời gian ({markers.length})
        </h3>
        <span className={`text-[10px] ${dark ? 'text-white/50' : 'text-slate-400'}`}>
          Nhấn để tua video
        </span>
      </div>

      <div className="space-y-2">
        {markers.map((m) => {
          const active = activeMarkerId === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMarker(m)}
              className={`w-full text-left rounded-xl p-3 border transition ${
                active
                  ? dark
                    ? 'bg-indigo-600/30 border-indigo-400 text-white'
                    : 'bg-indigo-50 border-indigo-400 text-slate-900 shadow-xs'
                  : dark
                  ? 'bg-white/5 border-white/10 text-white/85 hover:bg-white/10'
                  : 'bg-white border-slate-200 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono text-[11px] font-bold shrink-0">
                    {formatTimestampMmSs(m.timestampSeconds)}
                  </span>
                  <span className="text-xs font-semibold truncate">{m.title}</span>
                </div>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 font-medium ${
                    m.sourceType === 'verified_spec'
                      ? 'bg-emerald-500/15 text-emerald-600'
                      : m.sourceType === 'seller_info'
                      ? 'bg-amber-500/15 text-amber-600'
                      : 'bg-indigo-500/15 text-indigo-500'
                  }`}
                >
                  {EVIDENCE_SOURCE_LABELS[m.sourceType]}
                </span>
              </div>
              <p className={`mt-1.5 text-[11px] leading-relaxed ${dark ? 'text-white/70' : 'text-slate-600'}`}>
                {m.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
