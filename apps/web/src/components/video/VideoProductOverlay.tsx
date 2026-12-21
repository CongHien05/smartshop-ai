'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { useAuth } from '@/components/auth/AuthProvider';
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
  const { status } = useAuth();
  const { addToast } = useToast();

  if (products.length === 0) return null;

  const primary = products[0];

  const handleQuickAdd = async (e: React.MouseEvent, product: ProductCard) => {
    e.preventDefault();
    e.stopPropagation();
    if (!product.in_stock || addingId) return;
    if (status !== 'authenticated') {
      addToast('Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.', 'warning');
      return;
    }

    setAddingId(product.id);
    try {
      await addProductToCart(product.id, 1);
      onProductClick?.(product);
      addToast(`Đã thêm "${product.name}" vào giỏ hàng`, 'success');
    } catch (cause) {
      addToast(cause instanceof Error ? cause.message : 'Không thể thêm vào giỏ hàng', 'error');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="bg-black/75 backdrop-blur-md border border-white/20 rounded-2xl p-2.5 flex items-center gap-3 shadow-xl max-w-sm w-full">
      <Link
        href={`/san-pham/${primary.id}`}
        onClick={() => onProductClick?.(primary)}
        className="w-13 h-13 rounded-xl border border-white/15 shrink-0 overflow-hidden"
      >
        <ProductThumbnail
          src={primary.thumbnail_url}
          alt={primary.name}
          className="w-full h-full"
          fallbackTextClassName="text-lg"
        />
      </Link>

      <div className="min-w-0 flex-1">
        <button type="button" onClick={onOpenSheet} className="text-left w-full group">
          <p className="text-xs font-semibold text-white truncate group-hover:text-indigo-200 transition">
            {primary.name}
          </p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-xs font-bold text-indigo-300">
              {formatVND(primary.price_amount)}
            </span>
            {products.length > 1 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/15 text-white/90 font-medium">
                +{products.length - 1} SP khác
              </span>
            )}
          </div>
        </button>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {primary.in_stock ? (
          <button
            type="button"
            onClick={(e) => void handleQuickAdd(e, primary)}
            disabled={addingId === primary.id}
            className="min-h-9 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition disabled:opacity-60"
          >
            {addingId === primary.id ? 'Đang thêm...' : 'Thêm giỏ'}
          </button>
        ) : (
          <span className="px-2.5 py-1 rounded-xl bg-white/10 text-white/70 text-[11px] font-medium">
            Hết hàng
          </span>
        )}
        <button
          type="button"
          onClick={onOpenSheet}
          aria-label="Xem tất cả sản phẩm trong video"
          className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}
