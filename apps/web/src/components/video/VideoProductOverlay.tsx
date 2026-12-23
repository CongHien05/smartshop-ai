'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { useToast } from '@/components/ui/Toast';
import { addProductToCart } from '@/lib/api/commerce';
import ProductThumbnail from '@/components/ui/ProductThumbnail';

interface VideoProductOverlayProps {
  products: ProductCard[];
  onOpenSheet: () => void;
  onProductClick?: (product: ProductCard) => void;
}

export default function VideoProductOverlay({
  products,
  onOpenSheet,
  onProductClick,
}: VideoProductOverlayProps) {
  const [addingId, setAddingId] = useState<string | null>(null);
  const { addToast } = useToast();

  if (products.length === 0) return null;

  const primary = products[0];

  const handleQuickAdd = async (e: React.MouseEvent, product: ProductCard) => {
    e.preventDefault();
    e.stopPropagation();
    if (!product.in_stock || addingId) return;

    setAddingId(product.id);
    try {
      await addProductToCart(product.id, 1);
      onProductClick?.(product);
      addToast(`Đã thêm "${product.name}" vào giỏ hàng`, 'success');
    } catch {
      addToast('Không thể thêm vào giỏ hàng', 'error');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="bg-black/65 backdrop-blur-md border border-white/15 rounded-2xl p-2.5 flex items-center gap-3 shadow-xl max-w-sm w-full">
      {/* Thumbnail */}
      <Link
        href={`/san-pham/${primary.id}`}
        onClick={() => onProductClick?.(primary)}
        className="relative w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500/30 to-violet-500/30 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden"
      >
        <ProductThumbnail name={primary.name} thumbnailUrl={primary.thumbnail_url} initialClassName="text-lg" />
      </Link>

      {/* Info */}
      <div className="min-w-0 flex-1">
        <button
          onClick={onOpenSheet}
          className="text-left w-full group"
        >
          <p className="text-xs font-semibold text-white truncate group-hover:text-indigo-300 transition">
            {primary.name}
          </p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-xs font-bold text-indigo-300">
              {formatVND(primary.price_amount)}
            </span>
            {products.length > 1 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/15 text-white/80 font-medium">
                +{products.length - 1} SP khác
              </span>
            )}
          </div>
        </button>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {primary.in_stock ? (
          <button
            onClick={(e) => handleQuickAdd(e, primary)}
            disabled={addingId === primary.id}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition disabled:opacity-60"
          >
            {addingId === primary.id ? 'Đang thêm...' : 'Thêm giỏ'}
          </button>
        ) : (
          <span className="px-2.5 py-1 rounded-xl bg-white/10 text-white/60 text-[11px] font-medium">
            Hết hàng
          </span>
        )}
        <button
          onClick={onOpenSheet}
          aria-label="Xem tất cả sản phẩm trong video"
          className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}
