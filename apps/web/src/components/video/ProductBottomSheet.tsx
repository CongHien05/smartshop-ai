'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import type { ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import { parseVndInteger } from '@/lib/commerce-store';
import { useToast } from '@/components/ui/Toast';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import ProductPhoto from '@/components/noel/ProductPhoto';

interface ProductBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  videoId: string;
  products: ProductCard[];
  shopName?: string;
  onProductClick?: (product: ProductCard) => void;
}

export default function ProductBottomSheet({
  isOpen,
  onClose,
  videoId,
  products,
  shopName,
  onProductClick,
}: ProductBottomSheetProps) {
  const [rowFeedback, setRowFeedback] = useState<
    Record<string, { tone: 'success' | 'warning'; text: string }>
  >({});
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const { addToast } = useToast();
  const {
    cartItems,
    addToCart,
    getVideoDraftQty,
    setVideoDraftQty,
    resetVideoDraftQty,
    compareIds,
    toggleCompareId,
  } = useWebCommerce();
  const { isWishlisted, toggleWishlist, addProductToGiftBox } = useWebNoel();

  // Manage Escape, body scroll lock & restore focus cleanly on close (W03)
  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 20);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);

    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey, true);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddToCart = (product: ProductCard) => {
    if (!product.in_stock) return;
    const qty = getVideoDraftQty(videoId, product.id);
    const outcome = addToCart(product, qty);
    onProductClick?.(product);

    if (outcome.ok && outcome.addedQty > 0) {
      resetVideoDraftQty(videoId, product.id);
      setRowFeedback((prev) => ({
        ...prev,
        [product.id]: {
          tone: 'success',
          text: `Đã thêm ${outcome.addedQty} sản phẩm (hiện có ${outcome.nextQty} trong giỏ).`,
        },
      }));
      addToast(`Đã thêm ${outcome.addedQty} "${product.name}" vào giỏ hàng`, 'success');
    } else {
      const msg =
        outcome.reason === 'LIMIT_REACHED'
          ? 'Đã đạt tối đa 10 sản phẩm trong giỏ (giữ nguyên số đang chọn).'
          : 'Không thể thêm sản phẩm vào giỏ hàng.';
      setRowFeedback((prev) => ({
        ...prev,
        [product.id]: { tone: 'warning', text: msg },
      }));
      addToast(msg, 'warning');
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
        className="relative z-10 w-full md:max-w-lg bg-white text-slate-900 rounded-t-3xl md:rounded-3xl shadow-2xl max-h-[82vh] flex flex-col overflow-hidden"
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
              <p className="text-xs text-slate-500 mt-0.5">
                Cửa hàng: {shopName} · Mỗi sản phẩm chọn số lượng riêng
              </p>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách sản phẩm"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition"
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
            products.map((product) => {
              const draftQty = getVideoDraftQty(videoId, product.id);
              const existingInCart =
                cartItems.find((c) => c.product_id === product.id)?.quantity ?? 0;
              const unitVnd = parseVndInteger(product.price_amount);
              const inCompare = compareIds.includes(product.id);
              const feedback = rowFeedback[product.id];

              return (
                <div
                  key={product.id}
                  className="p-3.5 rounded-2xl border border-slate-100 bg-slate-50/80 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    <Link
                      href={`/san-pham/${product.id}`}
                      onClick={() => onProductClick?.(product)}
                      className="w-16 h-16 rounded-xl overflow-hidden shrink-0"
                    >
                      <ProductPhoto
                        productId={product.id}
                        productName={product.name}
                        imageUrl={product.thumbnail_url}
                        className="w-16 h-16 rounded-xl"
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
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-sm font-bold text-indigo-600">
                          {formatVND(product.price_amount)}
                        </span>
                        <span className={`text-[11px] font-medium ${product.in_stock ? 'text-green-600' : 'text-slate-400'}`}>
                          {product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                        </span>
                        {existingInCart > 0 && (
                          <span className="text-[11px] font-semibold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                            Trong giỏ: {existingInCart}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Per-row independent quantity stepper & subtotal */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                        <button
                          type="button"
                          disabled={!product.in_stock || draftQty <= 1}
                          onClick={() => setVideoDraftQty(videoId, product.id, draftQty - 1)}
                          aria-label={`Giảm số lượng ${product.name}`}
                          className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
                        >
                          −
                        </button>
                        <span className="w-8 text-center text-xs font-bold text-slate-900" aria-live="polite">
                          {draftQty}
                        </span>
                        <button
                          type="button"
                          disabled={!product.in_stock || draftQty >= 10}
                          onClick={() => setVideoDraftQty(videoId, product.id, draftQty + 1)}
                          aria-label={`Tăng số lượng ${product.name}`}
                          className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-xs text-slate-500">
                        Tạm tính: <strong className="text-slate-800">{formatVND(String(unitVnd * draftQty))}</strong>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddToCart(product)}
                      disabled={!product.in_stock}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Thêm {draftQty} vào giỏ
                    </button>
                  </div>

                  {/* Row actions: Gift Box + Wishlist + Compare + Similar AI + Detail */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!product.in_stock}
                      onClick={() => addProductToGiftBox(product.id)}
                      className="px-2.5 py-1 rounded-lg border border-[#093E33]/25 bg-[#E7F1ED] text-[#093E33] hover:bg-[#d7e9e2] text-[11px] font-semibold transition disabled:opacity-40"
                    >
                      + Hộp quà
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(product.id, product.name)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                        isWishlisted(product.id)
                          ? 'bg-[#FBECEE] text-[#A52638] border-[#A52638]/30'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-[#A52638]/40'
                      }`}
                    >
                      {isWishlisted(product.id) ? '♥ Đã lưu' : '♡ Lưu'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = toggleCompareId(product.id);
                        if (res.limitReached) {
                          addToast('Tối đa 4 sản phẩm trong danh sách so sánh.', 'warning');
                        } else {
                          addToast(
                            res.added
                              ? `Đã thêm "${product.name}" vào So sánh.`
                              : `Đã bỏ "${product.name}" khỏi So sánh.`,
                            'info'
                          );
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                        inCompare
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                      }`}
                    >
                      {inCompare ? '✓ Đã so sánh' : '+ So sánh'}
                    </button>
                    <Link
                      href={`/ai?contextProductId=${encodeURIComponent(product.id)}&fromVideoId=${encodeURIComponent(videoId)}`}
                      onClick={onClose}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-semibold transition"
                    >
                      Tìm tương tự AI →
                    </Link>
                    <Link
                      href={`/san-pham/${product.id}`}
                      onClick={() => onProductClick?.(product)}
                      className="ml-auto px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium transition"
                    >
                      Chi tiết
                    </Link>
                  </div>

                  {feedback && (
                    <div
                      className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px] font-medium ${
                        feedback.tone === 'success'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      <span>{feedback.text}</span>
                      {feedback.tone === 'success' && (
                        <Link href="/gio-hang" onClick={onClose} className="font-bold underline shrink-0">
                          Xem giỏ →
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              href="/gio-hang"
              onClick={onClose}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Xem giỏ hàng →
            </Link>
            {compareIds.length >= 2 && (
              <Link
                href="/so-sanh"
                onClick={onClose}
                className="text-xs font-semibold text-violet-700 hover:text-violet-800"
              >
                So sánh ({compareIds.length}) →
              </Link>
            )}
          </div>
          <span className="text-[11px] text-slate-400">Chế độ Demo</span>
        </div>
      </div>
    </div>
  );
}
