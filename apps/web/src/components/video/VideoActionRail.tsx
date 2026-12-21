'use client';

import React from 'react';

interface VideoActionRailProps {
  liked: boolean;
  onToggleLike: () => void;
  latestPinClock: string | null;
  pinCount: number;
  onPinMoment: () => void;
  trustBadgeCount?: number;
  onOpenTrustLens: () => void;
}

/**
 * Pulse Right Action Rail — strictly 3 honest controls matching SmartShop-Pulse.webp:
 * 1. Thích / Đã thích (#FF375E Coral Heart) — ZERO fabricated like counts!
 * 2. Ghim / 00:02 (#D1FF51 Acid Lime Bookmark) — pins real currentTime.
 * 3. TrustLens — opens honest provenance / catalog verification panel.
 */
export default function VideoActionRail({
  liked,
  onToggleLike,
  latestPinClock,
  pinCount,
  onPinMoment,
  trustBadgeCount = 0,
  onOpenTrustLens,
}: VideoActionRailProps) {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* 1. Like */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleLike();
        }}
        aria-pressed={liked}
        aria-label={liked ? 'Bỏ thích video' : 'Thích video'}
        className="flex flex-col items-center gap-1 group focus:outline-none"
      >
        <div
          className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-transform active:scale-90 ${
            liked
              ? 'bg-[#FF375E]/25 border-[#FF375E]/60 text-[#FF375E]'
              : 'bg-[#08090D]/55 border-white/15 text-white hover:bg-[#08090D]/75'
          }`}
        >
          <svg
            className={`w-5 h-5 transition-transform ${liked ? 'scale-110' : 'group-hover:scale-105'}`}
            fill={liked ? 'currentColor' : 'none'}
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
            />
          </svg>
        </div>
        <span
          className={`text-[11px] font-semibold drop-shadow ${
            liked ? 'text-[#FF375E]' : 'text-white/90'
          }`}
        >
          {liked ? 'Đã thích' : 'Thích'}
        </span>
      </button>

      {/* 2. Pin Moment (Ghim) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPinMoment();
        }}
        aria-label={
          latestPinClock
            ? `Ghim thêm mốc video (đã ghim ${pinCount} mốc, gần nhất ${latestPinClock})`
            : 'Ghim khoảnh khắc video hiện tại'
        }
        className="flex flex-col items-center gap-1 group focus:outline-none"
      >
        <div
          className={`relative w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-transform active:scale-90 ${
            latestPinClock
              ? 'bg-[#D1FF51]/20 border-[#D1FF51]/60 text-[#D1FF51]'
              : 'bg-[#08090D]/55 border-white/15 text-white hover:bg-[#08090D]/75'
          }`}
        >
          <svg
            className="w-5 h-5 transition-transform group-hover:scale-105"
            fill={latestPinClock ? 'currentColor' : 'none'}
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
            />
          </svg>
          {pinCount > 1 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D1FF51] text-[#101409] text-[10px] font-extrabold flex items-center justify-center">
              {pinCount}
            </span>
          )}
        </div>
        <span
          className={`text-[11px] font-semibold font-mono tabular-nums drop-shadow ${
            latestPinClock ? 'text-[#D1FF51]' : 'text-white/90 font-sans'
          }`}
        >
          {latestPinClock ?? 'Ghim'}
        </span>
      </button>

      {/* 3. TrustLens */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenTrustLens();
        }}
        aria-label="Mở TrustLens kiểm chứng nguồn thông tin"
        className="flex flex-col items-center gap-1 group focus:outline-none"
      >
        <div className="relative w-11 h-11 rounded-full bg-[#08090D]/55 border border-white/15 hover:bg-[#08090D]/75 backdrop-blur-md text-white flex items-center justify-center transition-transform active:scale-90">
          <svg
            className="w-5 h-5 transition-transform group-hover:scale-105"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
            />
          </svg>
          {trustBadgeCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#08090D] text-[10px] font-extrabold flex items-center justify-center">
              {trustBadgeCount}
            </span>
          )}
        </div>
        <span className="text-[11px] font-semibold text-white/90 drop-shadow">
          TrustLens
        </span>
      </button>
    </div>
  );
}
