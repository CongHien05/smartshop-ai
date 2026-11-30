'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import type { ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { mockApi } from '@/lib/mocks';
import { useToast } from '@/components/ui/Toast';

interface ProductBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  products: ProductCard[];
  shopName?: string;
  onProductClick?: (product: ProductCard) => void;
}

export default function ProductBottomSheet({
  isOpen,
  onClose,
  products,
  shopName,
  onProductClick,
}: ProductBottomSheetProps) {
  const [addingId, setAddingId] = useState<string | null>(null);
  const { addToast } = useToast();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddToCart = async (product: ProductCard) => {
    if (!product.in_stock || addingId) return;
    setAddingId(product.id);
    try {
      await mockApi.putCart({ product_id: product.id, quantity: 1 });
      onProductClick?.(product);
      addToast(`Đã thêm "${product.name}" vào giỏ hàng`, 'success');
    } catch {
      addToast('Không thể thêm vào giỏ hàng', 'error');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sản phẩm trong video"
        className="relative z-10 w-full md:max-w-md bg-white rounded-t-3xl md:rounded-3xl shadow-2xl max-h-[80vh] flex flex-col overflow-hidden"
      >
        {/* Drag handle (mobile) */}
        <div className="flex justify-center pt-3 pb-1 md:hidden">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Sản phẩm trong video ({products.length})
            </h2>
            {shopName && (
              <p className="text-xs text-slate-500 mt-0.5">Cửa hàng: {shopName}</p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Product list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {products.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm text-slate-500">Video này chưa gắn sản phẩm nào.</p>
            </div>
          ) : (
            products.map((product) => (
              <div
                key={product.id}
                className="flex items-center gap-3 p-3 rounded-2xl border border-slate-100 bg-slate-50/70 hover:bg-indigo-50/50 transition"
              >
                <Link
                  href={`/san-pham/${product.id}`}
                  onClick={() => onProductClick?.(product)}
                  className="w-16 h-16 rounded-xl bg-indigo-100 flex items-center justify-center shrink-0"
                >
                  <span className="text-2xl font-black text-indigo-400">
                    {product.name.charAt(0)}
                  </span>
                </Link>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/san-pham/${product.id}`}
                    onClick={() => onProductClick?.(product)}
                    className="text-sm font-semibold text-slate-900 hover:text-indigo-600 line-clamp-2 leading-snug"
                  >
                    {product.name}
                  </Link>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-bold text-indigo-600">
                      {formatVND(product.price_amount)}
                    </span>
                    <span className={`text-[11px] font-medium ${product.in_stock ? 'text-green-600' : 'text-slate-400'}`}>
                      {product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    onClick={() => handleAddToCart(product)}
                    disabled={!product.in_stock || addingId === product.id}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {addingId === product.id ? 'Đang thêm...' : 'Thêm giỏ'}
                  </button>
                  <Link
                    href={`/san-pham/${product.id}`}
                    onClick={() => onProductClick?.(product)}
                    className="px-3 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium text-center transition"
                  >
                    Chi tiết
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <Link
            href="/gio-hang"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            Xem giỏ hàng →
          </Link>
          <span className="text-[11px] text-slate-400">Chế độ Demo</span>
        </div>
      </div>
    </div>
  );
}
