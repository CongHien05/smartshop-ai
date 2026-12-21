'use client';

import React, { useEffect, useState } from 'react';
import type { ProductImage } from '@/lib/types';
import ProductThumbnail from './ProductThumbnail';

interface ProductGalleryProps {
  name: string;
  thumbnailUrl: string | null;
  images?: ProductImage[];
}

export default function ProductGallery({
  name,
  thumbnailUrl,
  images = [],
}: ProductGalleryProps) {
  const sortedUrls = (() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const ordered = [...images].sort((a, b) => a.position - b.position);
    for (const img of ordered) {
      if (img.url && !seen.has(img.url)) {
        seen.add(img.url);
        out.push(img.url);
      }
    }
    if (thumbnailUrl && !seen.has(thumbnailUrl)) {
      out.unshift(thumbnailUrl);
    }
    return out;
  })();

  const [activeIdx, setActiveIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);

  const currentUrl = sortedUrls[activeIdx] ?? thumbnailUrl ?? null;

  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
      if (e.key === 'ArrowRight' && sortedUrls.length > 1) {
        setActiveIdx((i) => (i + 1) % sortedUrls.length);
      }
      if (e.key === 'ArrowLeft' && sortedUrls.length > 1) {
        setActiveIdx((i) => (i - 1 + sortedUrls.length) % sortedUrls.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomOpen, sortedUrls.length]);

  return (
    <div className="space-y-3">
      <div className="relative group">
        <button
          type="button"
          onClick={() => currentUrl && setZoomOpen(true)}
          disabled={!currentUrl}
          aria-label={currentUrl ? `Phóng to ảnh ${name}` : name}
          className="block w-full aspect-square rounded-3xl overflow-hidden border border-slate-200/80 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <ProductThumbnail
            src={currentUrl}
            alt={name}
            fit="contain"
            priority
            className="w-full h-full bg-white"
            fallbackTextClassName="text-6xl"
          />
        </button>

        {currentUrl && (
          <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-slate-900/70 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm opacity-90 group-hover:opacity-100 transition">
            Chạm để phóng to{sortedUrls.length > 1 ? ` · ${activeIdx + 1}/${sortedUrls.length}` : ''}
          </span>
        )}
      </div>

      {sortedUrls.length > 1 && (
        <div className="flex gap-2.5 overflow-x-auto pb-1" role="list" aria-label="Thư viện ảnh sản phẩm">
          {sortedUrls.map((url, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={url}
                type="button"
                onClick={() => setActiveIdx(idx)}
                aria-label={`Xem ảnh ${idx + 1} của ${name}`}
                aria-current={active ? 'true' : undefined}
                className={`relative w-18 h-18 shrink-0 rounded-xl overflow-hidden border-2 transition ${
                  active ? 'border-indigo-600 ring-2 ring-indigo-200' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <ProductThumbnail src={url} alt={`${name} - ảnh ${idx + 1}`} className="w-full h-full" />
              </button>
            );
          })}
        </div>
      )}

      {zoomOpen && currentUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem lớn ảnh ${name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Đóng xem ảnh"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentUrl}
            alt={name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] object-contain rounded-2xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
