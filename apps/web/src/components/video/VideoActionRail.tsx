'use client';

import React, { useState } from 'react';
import Link from 'next/link';

interface VideoActionRailProps {
  shopName: string;
  shopId: string;
  liked?: boolean;
  onLike?: () => void;
  onShare?: () => void;
  productCount: number;
  onShowProducts?: () => void;
}

export default function VideoActionRail({
  shopName,
  shopId,
  liked = false,
  onLike,
  onShare,
  productCount,
  onShowProducts,
}: VideoActionRailProps) {
  const [isLiked, setIsLiked] = useState(liked);

  const handleLike = () => {
    setIsLiked(!isLiked);
    onLike?.();
  };

  return (
    <div className="flex flex-col items-center gap-5">
      {/* Shop avatar */}
      <Link
        href={`/cua-hang/${shopId}`}
        className="flex flex-col items-center gap-1 group"
        title={shopName}
      >
        <div className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center ring-2 ring-white shadow-lg group-hover:scale-105 transition">
          <span className="text-sm font-bold text-white">{shopName.charAt(0)}</span>
        </div>
        <span className="text-[10px] text-white/70 font-medium max-w-[52px] truncate">{shopName}</span>
      </Link>

      {/* Like */}
      <button
        onClick={handleLike}
        className="flex flex-col items-center gap-0.5 group"
        aria-label={isLiked ? 'Bỏ thích' : 'Thích'}
      >
        <div className={`w-10 h-10 rounded-full flex items-center justify-center transition ${isLiked ? 'bg-red-500/20' : 'bg-white/10 hover:bg-white/20'}`}>
          <svg className={`w-6 h-6 transition ${isLiked ? 'text-red-500 scale-110' : 'text-white'}`} fill={isLiked ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </div>
        <span className="text-[10px] text-white/60 font-medium">Thích</span>
      </button>

      {/* Products */}
      {productCount > 0 && (
        <button
          onClick={onShowProducts}
          className="flex flex-col items-center gap-0.5 group"
          aria-label="Xem sản phẩm"
        >
          <div className="relative w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-indigo-500 text-[9px] font-bold text-white flex items-center justify-center">
              {productCount}
            </span>
          </div>
          <span className="text-[10px] text-white/60 font-medium">Mua</span>
        </button>
      )}

      {/* Share */}
      <button
        onClick={() => {
          if (navigator.share) {
            navigator.share({ title: 'SmartShop AI Video', url: window.location.href }).catch(() => {});
          } else {
            navigator.clipboard.writeText(window.location.href).catch(() => {});
            onShare?.();
          }
        }}
        className="flex flex-col items-center gap-0.5 group"
        aria-label="Chia sẻ"
      >
        <div className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition">
          <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
          </svg>
        </div>
        <span className="text-[10px] text-white/60 font-medium">Chia sẻ</span>
      </button>
    </div>
  );
}
