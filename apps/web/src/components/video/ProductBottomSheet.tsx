'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import type { ProductCard } from '@/lib/types';
import { MOCK_PRODUCTS } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import { parseVndInteger } from '@/lib/commerce-store';
import { getWebPulseClip } from '@/lib/pulse/pulse-media';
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
  onOpenTrustLens?: () => void;
  inline?: boolean;
}

const ATTR_KEY_LABELS: Record<string, string> = {
  brand: 'Hãng',
  color: 'Màu',
  connectivity: 'Kết nối',
  bluetooth: 'Bluetooth',
  battery: 'Pin',
  waterproof: 'Chống nước',
  power: 'Công suất',
  material: 'Chất liệu',
  screen: 'Màn hình',
  gps: 'GPS',
  weight: 'Trọng lượng',
  capacity: 'Dung tích',
};

function extractCatalogSpecPills(productId: string): string[] {
  const detail = MOCK_PRODUCTS.find((p) => p.id === productId);
  if (!detail || !detail.attributes) return [];
  const pills: string[] = [];
  for (const [k, rawVal] of Object.entries(detail.attributes)) {
    if (pills.length >= 4) break;
    if (Array.isArray(rawVal)) {
      if (rawVal.length > 0) {
        const label = ATTR_KEY_LABELS[k] ?? k;
        pills.push(`${label}: ${rawVal.slice(0, 3).join(', ')}`);
      }
    } else if (typeof rawVal === 'string' && rawVal.trim()) {
      const label = ATTR_KEY_LABELS[k];
      pills.push(label ? `${label}: ${rawVal}` : rawVal);
    }
  }
  return pills;
}

export default function ProductBottomSheet({
  isOpen,
  onClose,
  videoId,
  products,
  shopName,
  onProductClick,
  onOpenTrustLens,
  inline = false,
}: ProductBottomSheetProps) {
  const [rowFeedback, setRowFeedback] = useState<
    Record<string, { tone: 'success' | 'warning'; text: string }>
  >({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const addLockRef = useRef<Record<string, number>>({});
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

  const pulseClip = getWebPulseClip(videoId);

  // Manage Escape, body scroll lock & restore focus cleanly on close (modal mode only)
  useEffect(() => {
    if (!isOpen || inline) return;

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
  }, [isOpen, inline, onClose]);

  if (!isOpen && !inline) return null;

  const handleAddToCart = (product: ProductCard) => {
    if (!product.in_stock) return;
    const now = Date.now();
    if (now - (addLockRef.current[product.id] ?? 0) < 350) return;
    addLockRef.current[product.id] = now;

    const qty = getVideoDraftQty(videoId, product.id);
    const outcome = addToCart(product, qty);
    onProductClick?.(product);

    if (outcome.ok && outcome.addedQty > 0) {
      resetVideoDraftQty(videoId, product.id);
      setJustAddedId(product.id);
      setTimeout(() => {
        setJustAddedId((curr) => (curr === product.id ? null : curr));
      }, 1500);
      setRowFeedback((prev) => ({
        ...prev,
        [product.id]: {
          tone: 'success',
          text:
            outcome.addedQty < qty
              ? `Đã thêm ${outcome.addedQty} (đạt trần 10 sản phẩm trong giỏ).`
              : `Đã thêm ${outcome.addedQty} sản phẩm (hiện có ${outcome.nextQty} trong giỏ).`,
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

  const innerContent = (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
        <div>
          <h2 className="text-[15px] font-bold text-white tracking-tight">
            Trong video {products.length > 1 ? `(${products.length})` : ''}
          </h2>
          {shopName && (
            <p className="text-[11px] text-[#BCBCC5] mt-0.5">
              {shopName} · Thông số từ danh mục Demo
            </p>
          )}
        </div>
        {!inline && (
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng sản phẩm"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Product list */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {products.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-[#BCBCC5]">Video này chưa gắn sản phẩm nào.</p>
          </div>
        ) : (
          products.map((product) => {
            const draftQty = getVideoDraftQty(videoId, product.id);
            const existingInCart =
              cartItems.find((c) => c.product_id === product.id)?.quantity ?? 0;
            const unitVnd = parseVndInteger(product.price_amount);
            const inCompare = compareIds.includes(product.id);
            const saved = isWishlisted(product.id);
            const feedback = rowFeedback[product.id];
            const specPills = extractCatalogSpecPills(product.id);
            const isJustAdded = justAddedId === product.id;

            return (
              <div
                key={product.id}
                className="p-3.5 rounded-2xl border border-white/12 bg-white/[0.04] space-y-3"
              >
                {/* Hero Row: 84px Studio Photo + Name + Acid Lime Price */}
                <div className="flex items-start gap-3.5">
                  <Link
                    href={`/san-pham/${product.id}`}
                    onClick={() => onProductClick?.(product)}
                    className="w-[84px] h-[84px] rounded-[16px] bg-white overflow-hidden shrink-0 ring-1 ring-white/15"
                  >
                    <ProductPhoto
                      productId={product.id}
                      productName={product.name}
                      imageUrl={product.thumbnail_url}
                      className="w-[84px] h-[84px] rounded-[16px]"
                      imgClassName="p-1.5"
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/san-pham/${product.id}`}
                      onClick={() => onProductClick?.(product)}
                      className="text-[14px] font-bold text-white hover:text-[#D1FF51] line-clamp-2 leading-snug transition-colors"
                    >
                      {product.name}
                    </Link>

                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span className="text-[16px] font-extrabold text-[#D1FF51] tabular-nums">
                        {formatVND(product.price_amount)}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          product.in_stock
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                      </span>
                      {existingInCart > 0 && (
                        <span className="text-[11px] font-semibold bg-white/12 text-white px-2 py-0.5 rounded-full">
                          Trong giỏ: {existingInCart}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Real Catalog Attribute Pills */}
                {specPills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {specPills.map((pill) => (
                      <span
                        key={pill}
                        className="px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/10 text-[11px] text-[#E4E4EA] font-medium"
                      >
                        {pill}
                      </span>
                    ))}
                  </div>
                )}

                {/* Honest TrustLens Provenance Row */}
                <div className="rounded-xl bg-white/[0.05] border border-white/10 px-3 py-2 flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <svg
                      className="w-4 h-4 text-[#D1FF51] shrink-0 mt-0.5"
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
                    <p className="text-[11px] text-[#BCBCC5] leading-relaxed">
                      {pulseClip
                        ? 'Thông số từ danh mục Demo · Ảnh AI & video 3D chỉ mang tính minh họa.'
                        : 'Thông số đối chiếu từ danh mục Demo. Kiểm tra chi tiết tại TrustLens.'}
                    </p>
                  </div>
                  {onOpenTrustLens && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!inline) onClose();
                        onOpenTrustLens();
                      }}
                      className="shrink-0 text-[11px] font-bold text-[#D1FF51] hover:underline"
                    >
                      TrustLens
                    </button>
                  )}
                </div>

                {/* Independent Quantity Stepper & Subtotal */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex items-center rounded-full border border-white/15 bg-[#08090D] overflow-hidden">
                    <button
                      type="button"
                      disabled={!product.in_stock || draftQty <= 1}
                      onClick={() => setVideoDraftQty(videoId, product.id, draftQty - 1)}
                      aria-label={`Giảm số lượng ${product.name}`}
                      className="w-9 h-9 flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-35 transition font-bold"
                    >
                      −
                    </button>
                    <span
                      className="w-9 text-center text-xs font-extrabold text-white tabular-nums"
                      aria-live="polite"
                    >
                      {draftQty}
                    </span>
                    <button
                      type="button"
                      disabled={!product.in_stock || draftQty >= 10}
                      onClick={() => setVideoDraftQty(videoId, product.id, draftQty + 1)}
                      aria-label={`Tăng số lượng ${product.name}`}
                      className="w-9 h-9 flex items-center justify-center text-white hover:bg-white/10 disabled:opacity-35 transition font-bold"
                    >
                      +
                    </button>
                  </div>

                  <div className="text-right">
                    <p className="text-[10px] text-[#BCBCC5]">Tạm tính</p>
                    <p className="text-[13px] font-extrabold text-white tabular-nums">
                      {formatVND(String(unitVnd * draftQty))}
                    </p>
                  </div>
                </div>

                {/* Secondary Quick Actions (Detail / Save / Compare / Gift Box) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    href={`/san-pham/${product.id}`}
                    onClick={() => onProductClick?.(product)}
                    className="px-2.5 py-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/12 text-white text-[11px] font-semibold transition"
                  >
                    Chi tiết
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleWishlist(product.id, product.name)}
                    aria-pressed={saved}
                    className={`px-2.5 py-1.5 rounded-full border text-[11px] font-semibold transition ${
                      saved
                        ? 'bg-[#FF375E]/20 text-[#FF375E] border-[#FF375E]/40'
                        : 'bg-white/5 border-white/15 text-white/85 hover:bg-white/12'
                    }`}
                  >
                    {saved ? '♥ Đã lưu' : '♡ Lưu'}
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
                    className={`px-2.5 py-1.5 rounded-full border text-[11px] font-semibold transition ${
                      inCompare
                        ? 'bg-[#D1FF51]/20 text-[#D1FF51] border-[#D1FF51]/45'
                        : 'bg-white/5 border-white/15 text-white/85 hover:bg-white/12'
                    }`}
                  >
                    {inCompare ? '✓ So sánh' : 'So sánh'}
                  </button>
                  <button
                    type="button"
                    disabled={!product.in_stock}
                    onClick={() => addProductToGiftBox(product.id)}
                    className="px-2.5 py-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 text-[11px] font-semibold transition disabled:opacity-35"
                  >
                    + Hộp quà
                  </button>
                </div>

                {/* Primary Bottom CTA Row: Sparkle Contextual AI (no auto-send!) + Acid Lime Add to Cart */}
                <div className="flex items-center gap-2 pt-1">
                  <Link
                    href={`/ai?contextProductId=${encodeURIComponent(product.id)}&fromVideoId=${encodeURIComponent(videoId)}`}
                    onClick={() => {
                      if (!inline) onClose();
                    }}
                    title="Hỏi Trợ lý AI về sản phẩm này (không tự gửi)"
                    aria-label={`Hỏi Trợ lý AI về ${product.name}`}
                    className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 flex items-center justify-center text-[#D1FF51] shrink-0 transition"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z"
                      />
                    </svg>
                  </Link>

                  <button
                    type="button"
                    onClick={() => handleAddToCart(product)}
                    disabled={!product.in_stock}
                    className={`flex-1 h-11 rounded-full font-extrabold text-xs tracking-tight flex items-center justify-center gap-1.5 transition active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed ${
                      isJustAdded
                        ? 'bg-emerald-400 text-[#081C15]'
                        : 'bg-[#D1FF51] hover:brightness-95 text-[#101409]'
                    }`}
                  >
                    {!product.in_stock ? (
                      'Tạm hết hàng'
                    ) : isJustAdded ? (
                      <>
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                        Đã thêm vào giỏ
                      </>
                    ) : (
                      `Thêm ${draftQty > 1 ? `${draftQty} ` : ''}vào giỏ`
                    )}
                  </button>
                </div>

                {feedback && (
                  <div
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px] font-medium ${
                      feedback.tone === 'success'
                        ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/30'
                        : 'bg-amber-500/15 text-amber-200 border border-amber-400/30'
                    }`}
                  >
                    <span>{feedback.text}</span>
                    {feedback.tone === 'success' && (
                      <Link
                        href="/gio-hang"
                        onClick={() => {
                          if (!inline) onClose();
                        }}
                        className="font-bold text-[#D1FF51] hover:underline shrink-0"
                      >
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
      <div className="px-5 py-3 border-t border-white/10 bg-[#08090D]/60 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href="/gio-hang"
            onClick={() => {
              if (!inline) onClose();
            }}
            className="text-xs font-bold text-[#D1FF51] hover:underline"
          >
            Xem giỏ hàng →
          </Link>
          {compareIds.length >= 2 && (
            <Link
              href="/so-sanh"
              onClick={() => {
                if (!inline) onClose();
              }}
              className="text-xs font-semibold text-white/80 hover:text-white"
            >
              So sánh ({compareIds.length}) →
            </Link>
          )}
        </div>
        <span className="text-[11px] text-[#BCBCC5]">Chế độ Demo</span>
      </div>
    </div>
  );

  if (inline) {
    return (
      <div className="flex-1 flex flex-col min-h-0 bg-[#17181F]/80 rounded-2xl border border-white/12 overflow-hidden">
        {innerContent}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Dark-glass Pulse Sheet */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sản phẩm trong video"
        className="relative z-10 w-full md:max-w-md bg-[#17181F] text-white border border-white/15 rounded-t-[28px] md:rounded-[28px] shadow-2xl max-h-[84vh] flex flex-col overflow-hidden"
      >
        {/* Drag handle (mobile) */}
        <div className="flex justify-center pt-3 pb-0.5 md:hidden">
          <div className="w-10 h-1 rounded-full bg-white/25" />
        </div>
        {innerContent}
      </div>
    </div>
  );
}
