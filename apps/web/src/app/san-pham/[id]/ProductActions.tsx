"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import type { ProductDetail } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { addProductToCart } from '@/lib/api/commerce';
import { useToast } from '@/components/ui/Toast';

export default function ProductActions({ product }: { product: ProductDetail }) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const { success, error } = useToast();
  const { status } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const isLoggedIn = status === 'authenticated';

  async function add(buyNow: boolean) {
    if (!isLoggedIn || busy) return;
    setBusy(true);
    try {
      await addProductToCart(product.id, qty);
      setAdded(true);
      success(`Đã thêm ${qty} sản phẩm vào giỏ hàng.`);
      if (buyNow) router.push(`/thanh-toan?shop=${encodeURIComponent(product.shop_id)}`);
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'Không thể cập nhật giỏ hàng.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Quantity selector */}
      {product.in_stock && (
        <div className="flex items-center gap-4">
          <label className="text-sm font-medium text-slate-700">Số lượng:</label>
          <div className="flex items-center rounded-xl border border-slate-200 bg-white overflow-hidden">
            <button
              onClick={() => setQty(q => Math.max(1, q - 1))}
              disabled={qty <= 1}
              aria-label="Giảm số lượng"
              className="w-10 h-10 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" /></svg>
            </button>
            <span className="w-12 text-center text-sm font-semibold text-slate-900" aria-live="polite" aria-label={`Số lượng: ${qty}`}>{qty}</span>
            <button
              onClick={() => setQty(q => Math.min(10, q + 1))}
              disabled={qty >= 10}
              aria-label="Tăng số lượng"
              className="w-10 h-10 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
            </button>
          </div>
        </div>
      )}

      {/* Action buttons */}
      {product.in_stock ? (
        isLoggedIn ? (
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => void add(false)} disabled={busy}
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
              onClick={() => void add(true)} disabled={busy}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-bold text-sm text-white hover:bg-indigo-700 transition shadow-sm"
            >
              Mua ngay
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

    </div>
  );
}
