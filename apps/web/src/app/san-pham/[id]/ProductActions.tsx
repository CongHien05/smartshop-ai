"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ProductDetail } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { addProductToCart, setCartItemQuantity } from '@/lib/api/commerce';
import {
  readScopedLocalState,
  recordRecentlyViewed,
  toggleWishlistItem,
} from '@/lib/local-preferences';
import { useToast } from '@/components/ui/Toast';

export default function ProductActions({ product }: { product: ProductDetail }) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);
  const { success, info, error } = useToast();
  const { status, profile } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const isLoggedIn = status === 'authenticated';
  const ownerScope = profile?.id ?? 'guest';

  useEffect(() => {
    recordRecentlyViewed(ownerScope, product.id);
    const timer = setTimeout(() => {
      const local = readScopedLocalState(ownerScope);
      setWishlisted(local.wishlistIds.includes(product.id));
    }, 0);
    return () => clearTimeout(timer);
  }, [ownerScope, product.id]);

  async function add(buyNow: boolean) {
    if (!isLoggedIn || busy) return;
    setBusy(true);
    try {
      if (buyNow) {
        // Set exact chosen quantity for Buy Now and pass BOTH shop & product so checkout selects ONLY this product!
        const updatedCart = await setCartItemQuantity(product.id, qty);
        const targetItem = updatedCart.items.find((i) => i.product_id === product.id);
        const query = new URLSearchParams({
          shop: product.shop_id,
          product: product.id,
        });
        if (targetItem?.id) query.set('items', targetItem.id);
        router.push(`/thanh-toan?${query.toString()}`);
      } else {
        await addProductToCart(product.id, qty);
        setAdded(true);
        success(`Đã thêm ${qty} sản phẩm vào giỏ hàng.`);
      }
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'Không thể cập nhật giỏ hàng.');
    } finally {
      setBusy(false);
    }
  }

  function handleWishlist() {
    const res = toggleWishlistItem(ownerScope, product.id);
    setWishlisted(res.saved);
    info(
      res.saved
        ? `Đã lưu "${product.name}" vào danh sách yêu thích (trên thiết bị này).`
        : `Đã bỏ "${product.name}" khỏi danh sách yêu thích.`
    );
  }

  return (
    <div className="space-y-4">
      {product.in_stock && (
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label className="text-sm font-medium text-slate-700">Số lượng:</label>
            <div className="flex items-center rounded-xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setQty(q => Math.max(1, q - 1))}
                disabled={qty <= 1}
                aria-label="Giảm số lượng"
                className="w-10 h-10 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                </svg>
              </button>
              <span className="w-12 text-center text-sm font-semibold text-slate-900" aria-live="polite" aria-label={`Số lượng: ${qty}`}>{qty}</span>
              <button
                type="button"
                onClick={() => setQty(q => Math.min(10, q + 1))}
                disabled={qty >= 10}
                aria-label="Tăng số lượng"
                className="w-10 h-10 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleWishlist}
            aria-pressed={wishlisted}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              wishlisted
                ? 'border-rose-200 bg-rose-50 text-rose-600'
                : 'border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:text-rose-600'
            }`}
          >
            <svg className="w-4 h-4" fill={wishlisted ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
            {wishlisted ? 'Đã thích' : 'Yêu thích'}
          </button>
        </div>
      )}

      {product.in_stock ? (
        isLoggedIn ? (
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => void add(false)}
              disabled={busy}
              className={`flex-1 min-h-11 flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-bold text-sm transition-all duration-150 ${added ? 'bg-green-600 text-white' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'}`}
            >
              {added ? (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  Đã thêm vào giỏ
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  Thêm vào giỏ
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void add(true)}
              disabled={busy}
              className="flex-1 min-h-11 flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-bold text-sm text-white hover:bg-indigo-700 disabled:opacity-60 transition shadow-sm"
            >
              Mua ngay
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
              Vui lòng <Link href={`/dang-nhap?next=${encodeURIComponent('/san-pham/' + product.id)}`} className="font-semibold text-indigo-600 hover:underline">đăng nhập</Link> để thêm sản phẩm vào giỏ hàng hoặc mua ngay.
            </p>
            <Link
              href={`/dang-nhap?next=${encodeURIComponent('/san-pham/' + product.id)}`}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-bold text-sm text-white hover:bg-indigo-700 transition shadow-sm"
            >
              Đăng nhập để mua
            </Link>
          </div>
        )
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
          <span>Sản phẩm tạm thời hết hàng.</span>
          <button
            type="button"
            onClick={handleWishlist}
            aria-pressed={wishlisted}
            className="text-xs font-semibold text-indigo-600 hover:underline shrink-0"
          >
            {wishlisted ? '✓ Đã lưu yêu thích' : '+ Lưu theo dõi'}
          </button>
        </div>
      )}
    </div>
  );
}
