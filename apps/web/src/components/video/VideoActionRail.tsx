'use client';

import React from 'react';
import Link from 'next/link';

interface VideoActionRailProps {
  shopName: string;
  shopId: string;
  liked?: boolean;
  onLike?: () => void;
  pinnedLabel?: string | null;
  onPin?: () => void;
  onShare?: () => void;
  productCount: number;
  onShowProducts?: () => void;
}

export default function VideoActionRail({
  shopName,
  shopId,
  liked = false,
  onLike,
  pinnedLabel = null,
  onPin,
  onShare,
  productCount,
  onShowProducts,
}: VideoActionRailProps) {
  return (
    <div className="flex flex-col items-center gap-3.5">
      {/* Shop avatar */}
      <Link
        href={`/cua-hang/${shopId}`}
        className="flex flex-col items-center gap-1 group"
        title={shopName}
        aria-label={`Xem cửa hàng ${shopName}`}
      >
        <div className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center ring-2 ring-white shadow-lg group-hover:scale-105 transition">
          <span className="text-sm font-bold text-white">{shopName.charAt(0).toUpperCase()}</span>
        </div>
        <span className="text-[10px] text-white font-semibold max-w-[58px] truncate px-1.5 py-0.5 rounded-full bg-black/55 backdrop-blur-sm">
          {shopName}
        </span>
      </Link>

      {/* Like */}
      <button
        type="button"
        onClick={onLike}
        className="flex flex-col items-center gap-1 group"
        aria-label={liked ? 'Bỏ thích video' : 'Thích video'}
        aria-pressed={liked}
      >
        <div
          className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-md border shadow-lg transition ${
            liked
              ? 'bg-rose-500/90 border-rose-300/60'
              : 'bg-black/55 hover:bg-black/75 border-white/20'
          }`}
        >
          <svg
            className={`w-5 h-5 transition ${liked ? 'text-white scale-110' : 'text-white'}`}
            fill={liked ? 'currentColor' : 'none'}
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </div>
        <span className="text-[10px] text-white font-semibold drop-shadow">Thích</span>
      </button>

      {/* Pin Moment (Pulse) */}
      {onPin && (
        <button
          type="button"
          onClick={onPin}
          className="flex flex-col items-center gap-1 group"
          aria-label={pinnedLabel ? `Đã ghim tại ${pinnedLabel}` : 'Ghim khoảnh khắc video'}
          aria-pressed={Boolean(pinnedLabel)}
        >
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-md border shadow-lg transition ${
              pinnedLabel
                ? 'bg-lime-300 text-slate-950 border-lime-200'
                : 'bg-black/55 hover:bg-black/75 text-white border-white/20'
            }`}
          >
            <svg className="w-5 h-5" fill={pinnedLabel ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
            </svg>
          </div>
          <span className="text-[10px] text-white font-semibold drop-shadow">
            {pinnedLabel ?? 'Ghim'}
          </span>
        </button>
      )}

      {/* Products */}
      {productCount > 0 && (
        <button
          type="button"
          onClick={onShowProducts}
          className="flex flex-col items-center gap-1 group"
          aria-label={`Xem ${productCount} sản phẩm trong video`}
        >
          <div className="relative w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 shadow-lg flex items-center justify-center transition">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
            <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-indigo-600 text-[10px] font-bold text-white flex items-center justify-center border border-white/40">
              {productCount}
            </span>
          </div>
          <span className="text-[10px] text-white font-semibold drop-shadow">Sản phẩm</span>
        </button>
      )}

      {/* Share */}
      <button
        type="button"
        onClick={() => {
          if (navigator.share) {
            navigator.share({ title: 'SmartShop AI Video', url: window.location.href }).catch(() => {});
          } else {
            navigator.clipboard.writeText(window.location.href).catch(() => {});
            onShare?.();
          }
        }}
        className="flex flex-col items-center gap-1 group"
        aria-label="Chia sẻ video"
      >
        <div className="w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 shadow-lg flex items-center justify-center transition">
          <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
          </svg>
        </div>
        <span className="text-[10px] text-white font-semibold drop-shadow">Chia sẻ</span>
      </button>
    </div>
  );
}
