'use client';

import React from 'react';
import type { ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import ProductPhoto from '@/components/noel/ProductPhoto';

interface VideoProductOverlayProps {
  products: ProductCard[];
  shortTitle?: string;
  onOpenSheet: () => void;
  onProductClick?: (product: ProductCard) => void;
}

/**
 * Pulse Single Dark-Glass Product Bar matching SmartShop-Pulse.webp:
 * - 54x54 studio photo on clean light card stage
 * - Concise 1-line title + #D1FF51 Acid Lime bold price
 * - ONE clean #D1FF51 pill CTA ("Xem ›") — no overcrowded duplicate action buttons!
 */
export default function VideoProductOverlay({
  products,
  shortTitle,
  onOpenSheet,
  onProductClick,
}: VideoProductOverlayProps) {
  if (products.length === 0) return null;

  const primary = products[0];
  const displayName = shortTitle || primary.name;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onProductClick?.(primary);
        onOpenSheet();
      }}
      aria-label={`Xem sản phẩm ${primary.name}, giá ${formatVND(primary.price_amount)}`}
      className="w-full text-left bg-[#17181F]/88 hover:bg-[#17181F]/95 backdrop-blur-xl border border-white/16 rounded-[20px] p-2.5 flex items-center gap-3 shadow-2xl transition active:scale-[0.99] group"
    >
      {/* 54x54 clean studio photo */}
      <div className="w-[52px] h-[52px] rounded-[14px] bg-white overflow-hidden shrink-0 ring-1 ring-white/15">
        <ProductPhoto
          productId={primary.id}
          productName={primary.name}
          imageUrl={primary.thumbnail_url}
          className="w-[52px] h-[52px] rounded-[14px]"
          imgClassName="p-1"
        />
      </div>

      {/* Product title & Acid Lime price */}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-bold text-white truncate leading-snug group-hover:text-[#D1FF51] transition-colors">
          {displayName}
        </p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[14px] font-extrabold text-[#D1FF51] tabular-nums">
            {formatVND(primary.price_amount)}
          </span>
          {products.length > 1 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/12 text-white/85 font-semibold shrink-0">
              +{products.length - 1} món
            </span>
          )}
          {!primary.in_stock && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-semibold shrink-0">
              Hết hàng
            </span>
          )}
        </div>
      </div>

      {/* Single Acid Lime CTA Pill */}
      <span className="shrink-0 inline-flex items-center gap-1 px-4 py-2.5 rounded-full bg-[#D1FF51] text-[#101409] text-xs font-extrabold tracking-tight shadow-sm group-hover:brightness-95 transition">
        Xem
        <span aria-hidden="true" className="text-sm leading-none">
          ›
        </span>
      </span>
    </button>
  );
}
