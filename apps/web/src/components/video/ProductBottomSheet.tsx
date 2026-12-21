'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { addProductToCart, setCartItemQuantity } from '@/lib/api/commerce';
import { getProductQuantity, setProductQuantity } from '@/lib/catalog-helpers';
import { useAuth } from '@/components/auth/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';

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
  const [qtyByProductId, setQtyByProductId] = useState<Record<string, number>>({});
  const { status } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddToCart = async (product: ProductCard, buyNow = false) => {
    if (!product.in_stock || addingId) return;
    if (status !== 'authenticated') {
      addToast('Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.', 'warning');
      return;
    }
    const qty = getProductQuantity(qtyByProductId, product.id, 1);
    setAddingId(product.id);
    try {
      if (buyNow) {
        const cart = await setCartItemQuantity(product.id, qty);
        const item = cart.items.find((i) => i.product_id === product.id);
        onProductClick?.(product);
        onClose();
        const qs = new URLSearchParams({ shop: product.shop_id, product: product.id });
        if (item?.id) qs.set('items', item.id);
        router.push(`/thanh-toan?${qs.toString()}`);
      } else {
        await addProductToCart(product.id, qty);
        onProductClick?.(product);
        addToast(`Đã thêm ${qty} × "${product.name}" vào giỏ hàng`, 'success');
      }
    } catch (cause) {
      addToast(cause instanceof Error ? cause.message : 'Không thể thêm vào giỏ hàng', 'error');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sản phẩm trong video"
        className="relative z-10 w-full md:max-w-md bg-white text-slate-900 rounded-t-3xl md:rounded-3xl shadow-2xl max-h-[82vh] flex flex-col overflow-hidden"
      >
        <div className="flex justify-center pt-3 pb-1 md:hidden">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900">
              Sản phẩm trong video ({products.length})
            </h2>
            {shopName && (
              <p className="text-xs text-slate-500 mt-0.5 truncate">Cửa hàng: {shopName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition shrink-0"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {products.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm text-slate-500">Video này chưa gắn sản phẩm nào.</p>
            </div>
          ) : (
            products.map((product) => {
              const qty = getProductQuantity(qtyByProductId, product.id, 1);
              return (
                <div
                  key={product.id}
                  className="p-3 rounded-2xl border border-slate-100 bg-slate-50/70 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <Link
                      href={`/san-pham/${product.id}`}
                      onClick={() => onProductClick?.(product)}
                      className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200/70 shrink-0"
                    >
                      <ProductThumbnail
                        src={product.thumbnail_url}
                        alt={product.name}
                        className="w-full h-full"
                        fallbackTextClassName="text-xl"
                      />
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
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setQtyByProductId((prev) => setProductQuantity(prev, product.id, qty - 1))}
                        disabled={qty <= 1}
                        aria-label={`Giảm số lượng ${product.name}`}
                        className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="w-8 text-center text-xs font-bold text-slate-900">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQtyByProductId((prev) => setProductQuantity(prev, product.id, qty + 1))}
                        disabled={qty >= 10}
                        aria-label={`Tăng số lượng ${product.name}`}
                        className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleAddToCart(product, false)}
                        disabled={!product.in_stock || addingId === product.id}
                        className="min-h-9 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition disabled:opacity-50"
                      >
                        {addingId === product.id ? 'Đang thêm...' : 'Thêm giỏ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAddToCart(product, true)}
                        disabled={!product.in_stock || addingId === product.id}
                        className="min-h-9 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition disabled:opacity-50"
                      >
                        Mua ngay
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <Link href="/gio-hang" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
            Xem giỏ hàng →
          </Link>
        </div>
      </div>
    </div>
  );
}
