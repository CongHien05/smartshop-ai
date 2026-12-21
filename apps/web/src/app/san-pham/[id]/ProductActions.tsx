"use client";

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ProductDetail } from '@/lib/types';
import { useToast } from '@/components/ui/Toast';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import { DEMO_MODE } from '@/lib/mocks';
import { getWebPulseClipByProductId } from '@/lib/pulse/pulse-media';

export default function ProductActions({ product }: { product: ProductDetail }) {
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [buyNowBusy, setBuyNowBusy] = useState(false);
  const [buyNowConflictOpen, setBuyNowConflictOpen] = useState(false);
  const busyLockRef = useRef(false);

  const { success, warning, info } = useToast();
  const {
    cartItems,
    addToCart,
    setCartProductQty,
    setSelectedCartItemIds,
    compareIds,
    toggleCompareId,
  } = useWebCommerce();
  const { isWishlisted, toggleWishlist, addProductToGiftBox, recordRecentlyViewed } = useWebNoel();

  useEffect(() => {
    if (product?.id) {
      recordRecentlyViewed(product.id);
    }
  }, [product?.id, recordRecentlyViewed]);

  const isLoggedIn = DEMO_MODE;
  const existingCartItem = cartItems.find((i) => i.product_id === product.id);
  const inCompare = compareIds.includes(product.id);
  const saved = isWishlisted(product.id);
  const pulseClip = DEMO_MODE ? getWebPulseClipByProductId(product.id) : null;

  function handleAddToCart() {
    if (!isLoggedIn || !product.in_stock) return;
    const outcome = addToCart(product, qty);
    if (!outcome.ok) {
      warning(
        outcome.reason === 'LIMIT_REACHED'
          ? `"${product.name}" đã đạt giới hạn tối đa 10 sản phẩm trong giỏ.`
          : 'Không thể thêm sản phẩm này vào giỏ hàng.'
      );
      return;
    }
    setAdded(true);
    success(
      outcome.addedQty < qty
        ? `Đã thêm ${outcome.addedQty} "${product.name}" (đạt trần 10 sản phẩm)`
        : `Đã thêm ${outcome.addedQty} "${product.name}" vào giỏ hàng`
    );
    setTimeout(() => setAdded(false), 1800);
  }

  function goSingleItemCheckout(cartItemId: string) {
    setSelectedCartItemIds([cartItemId]);
    router.push(`/thanh-toan?items=${encodeURIComponent(cartItemId)}`);
    setTimeout(() => {
      busyLockRef.current = false;
      setBuyNowBusy(false);
    }, 500);
  }

  function handleBuyNow() {
    if (!isLoggedIn || !product.in_stock || busyLockRef.current) return;

    if (existingCartItem) {
      if (existingCartItem.quantity !== qty) {
        setBuyNowConflictOpen(true);
        return;
      }
      busyLockRef.current = true;
      setBuyNowBusy(true);
      goSingleItemCheckout(existingCartItem.id);
      return;
    }

    busyLockRef.current = true;
    setBuyNowBusy(true);
    const outcome = addToCart(product, qty);
    if (outcome.ok && outcome.cartItemId) {
      goSingleItemCheckout(outcome.cartItemId);
    } else {
      busyLockRef.current = false;
      setBuyNowBusy(false);
      warning('Không thể khởi tạo đơn mua ngay cho sản phẩm này.');
    }
  }

  function handleBuyNowUseExisting() {
    if (!existingCartItem || busyLockRef.current) return;
    setBuyNowConflictOpen(false);
    busyLockRef.current = true;
    setBuyNowBusy(true);
    goSingleItemCheckout(existingCartItem.id);
  }

  function handleBuyNowReplaceQty() {
    if (!existingCartItem || busyLockRef.current) return;
    setBuyNowConflictOpen(false);
    busyLockRef.current = true;
    setBuyNowBusy(true);
    const updated = setCartProductQty(product, qty);
    if (updated.ok && updated.cartItemId) {
      info(`Đã cập nhật số lượng sang ${updated.nextQty} để thanh toán riêng sản phẩm này.`);
      goSingleItemCheckout(updated.cartItemId);
    } else {
      busyLockRef.current = false;
      setBuyNowBusy(false);
    }
  }

  function handleToggleCompare() {
    const res = toggleCompareId(product.id);
    if (res.limitReached) {
      warning('Chỉ so sánh tối đa 4 sản phẩm cùng lúc.');
      return;
    }
    info(
      res.added
        ? `Đã thêm "${product.name}" vào So sánh thông minh.`
        : `Đã bỏ "${product.name}" khỏi danh sách So sánh.`
    );
  }

  return (
    <div className="space-y-4">
      {/* Quantity selector */}
      {product.in_stock && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <label className="text-sm font-medium text-slate-700">Số lượng:</label>
            <div className="flex items-center rounded-xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                disabled={qty <= 1}
                aria-label="Giảm số lượng"
                className="w-10 h-10 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" /></svg>
              </button>
              <span className="w-12 text-center text-sm font-semibold text-slate-900" aria-live="polite" aria-label={`Số lượng: ${qty}`}>{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(10, q + 1))}
                disabled={qty >= 10}
                aria-label="Tăng số lượng"
                className="w-10 h-10 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
              </button>
            </div>
          </div>
          {existingCartItem && (
            <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full">
              Đang có {existingCartItem.quantity} trong giỏ
            </span>
          )}
        </div>
      )}

      {/* Action buttons */}
      {product.in_stock ? (
        isLoggedIn ? (
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleAddToCart}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-bold text-sm transition-all duration-150 ${added ? 'bg-green-600 text-white' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'}`}
            >
              {added ? (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                  Đã thêm vào giỏ
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                  Thêm vào giỏ
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleBuyNow}
              disabled={buyNowBusy}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-bold text-sm text-white hover:bg-indigo-700 disabled:opacity-60 transition shadow-sm"
            >
              {buyNowBusy ? 'Đang chuyển thanh toán...' : 'Mua ngay'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
              Vui lòng <Link href="/dang-nhap" className="font-semibold text-indigo-600 hover:underline">đăng nhập</Link> để thêm sản phẩm vào giỏ hàng.
            </p>
            <Link href="/dang-nhap" className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-bold text-sm text-white hover:bg-indigo-700 transition shadow-sm">
              Đăng nhập để mua
            </Link>
          </div>
        )
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 text-center">
          Sản phẩm tạm thời hết hàng. Vui lòng quay lại sau.
        </div>
      )}

      {/* Secondary decision tools: Gift Box, Wishlist, Compare & Similar AI */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!product.in_stock}
          onClick={() => addProductToGiftBox(product.id)}
          className="rounded-xl border border-[var(--color-primary)]/25 bg-[var(--color-primary-light)] px-3.5 py-2 text-xs font-semibold text-[var(--color-primary)] hover:opacity-90 transition disabled:opacity-40"
        >
          + Thêm vào Hộp quà
        </button>
        <button
          type="button"
          onClick={() => toggleWishlist(product.id, product.name)}
          aria-pressed={saved}
          className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
            saved
              ? 'border-[var(--color-saved)]/30 bg-[var(--color-saved-bg)] text-[var(--color-saved)]'
              : 'border-slate-200 bg-white text-slate-700 hover:border-[var(--color-saved)]/40'
          }`}
        >
          {saved ? '♥ Đã lưu' : '♡ Lưu sản phẩm'}
        </button>
        <button
          type="button"
          onClick={handleToggleCompare}
          className={`flex-1 min-w-[140px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
            inCompare
              ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
          }`}
        >
          {inCompare ? '✓ Đã lưu so sánh' : '+ Thêm vào So sánh'}
        </button>
        <Link
          href={`/ai?contextProductId=${encodeURIComponent(product.id)}`}
          className="flex-1 min-w-[180px] rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-center text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
        >
          Tìm món tương tự trong ngân sách →
        </Link>
        {pulseClip && (
          <Link
            href={`/video?v=${encodeURIComponent(pulseClip.id)}`}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#17181F] hover:bg-[#222430] border border-[#D1FF51]/40 px-4 py-2 text-xs font-bold text-white transition"
          >
            <span className="inline-flex w-5 h-5 rounded-full bg-[#D1FF51] text-[#101409] items-center justify-center text-[10px]">
              ▶
            </span>
            <span>Xem video 3D · “{pulseClip.hook}”</span>
          </Link>
        )}
      </div>

      {/* Buy Now conflict resolution box */}
      {buyNowConflictOpen && existingCartItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận số lượng mua ngay"
          className="rounded-2xl border border-indigo-200 bg-indigo-50/80 p-4 space-y-3"
        >
          <p className="text-sm font-bold text-slate-900">
            Sản phẩm đã có {existingCartItem.quantity} trong giỏ hàng
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Bạn đang chọn mua {qty}. Mua ngay chỉ thanh toán riêng sản phẩm này và giữ nguyên toàn bộ các sản phẩm khác trong giỏ hàng.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleBuyNowUseExisting}
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition"
            >
              Dùng số đang có ({existingCartItem.quantity})
            </button>
            <button
              type="button"
              onClick={handleBuyNowReplaceQty}
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              Đổi sang số mới ({qty})
            </button>
            <button
              type="button"
              onClick={() => setBuyNowConflictOpen(false)}
              className="rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-700 transition"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {DEMO_MODE && (
        <p className="text-xs text-slate-400 text-center italic">
          Demo — Đồng bộ giỏ hàng cục bộ · Mua ngay chỉ thanh toán đúng sản phẩm đã chọn
        </p>
      )}
    </div>
  );
}
