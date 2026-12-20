'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ProductPhoto from '@/components/noel/ProductPhoto';
import { MOCK_PRODUCTS, MOCK_SHOPS } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import {
  evaluateGiftBoxMetrics,
  validateBudgetVndInput,
} from '@/lib/noel/gift-engine';

export default function GiftBoxPage() {
  const router = useRouter();
  const {
    giftBox,
    giftBoxCanUndo,
    setGiftBoxBudget,
    removeProductFromGiftBox,
    swapGiftBoxProduct,
    undoGiftBoxChange,
    syncGiftBoxPrices,
    addGiftBoxToCart,
    isWishlisted,
    toggleWishlist,
  } = useWebNoel();

  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetRaw, setBudgetRaw] = useState(
    giftBox.budgetVnd !== null ? String(giftBox.budgetVnd) : ''
  );
  const [budgetErr, setBudgetErr] = useState<string | null>(null);

  const metrics = useMemo(
    () =>
      evaluateGiftBoxMetrics({
        productIds: giftBox.productIds,
        products: MOCK_PRODUCTS,
        budgetVnd: giftBox.budgetVnd,
        priceSnapshot: giftBox.priceSnapshot,
      }),
    [giftBox.productIds, giftBox.budgetVnd, giftBox.priceSnapshot]
  );

  const primaryShopName =
    metrics.shopIds.length === 1
      ? MOCK_SHOPS.find((s) => s.id === metrics.shopIds[0])?.name ?? metrics.shopIds[0]
      : null;

  const progressPct =
    giftBox.budgetVnd && giftBox.budgetVnd > 0
      ? Math.min(100, Math.round((metrics.totalVnd / giftBox.budgetVnd) * 100))
      : 0;

  function handleSaveBudget(e: React.FormEvent) {
    e.preventDefault();
    const check = validateBudgetVndInput(budgetRaw);
    if (!check.valid) {
      setBudgetErr(check.error);
      return;
    }
    setBudgetErr(null);
    setGiftBoxBudget(check.value);
    setEditingBudget(false);
  }

  function handleSwapLastOrFirst() {
    if (metrics.items.length === 0) return;
    const target = metrics.items[metrics.items.length - 1];
    swapGiftBoxProduct(target.id);
  }

  function handleAddBoxToCart() {
    const res = addGiftBoxToCart();
    if (res.ok && res.addedCount > 0) {
      router.push('/gio-hang');
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <Link
              href="/qua-tang"
              className="text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-primary)]"
            >
              ← Tìm quà theo ngân sách
            </Link>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-normal text-[var(--color-text)]">
              Hộp quà của bạn
            </h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {giftBox.title} · Chọn 1 đến 3 sản phẩm còn hàng
            </p>
          </div>
          {giftBoxCanUndo && (
            <button
              type="button"
              onClick={undoGiftBoxChange}
              className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]"
            >
              ↺ Hoàn tác
            </button>
          )}
        </div>

        {/* Budget Summary Card (matching mobile.webp center panel) */}
        <section className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-xs mb-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[var(--color-muted)]">Tổng giá trị hộp quà</p>
              <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-[var(--color-primary)]">
                {formatVND(metrics.totalVnd)}
              </p>
            </div>
            <div className="text-right">
              {giftBox.budgetVnd !== null ? (
                <>
                  <p className="text-xs text-[var(--color-muted)]">
                    Ngân sách: <strong className="text-[var(--color-text)]">{formatVND(giftBox.budgetVnd)}</strong>
                  </p>
                  <p
                    className={`mt-1 text-xs font-bold ${
                      metrics.isOverBudget ? 'text-[#A52638]' : 'text-[#093E33]'
                    }`}
                  >
                    {metrics.balanceVnd === 0
                      ? 'Vừa khít ngân sách (0 ₫)'
                      : metrics.isOverBudget
                      ? `Vượt ${formatVND(Math.abs(metrics.balanceVnd ?? 0))}`
                      : `Còn lại ${formatVND(metrics.balanceVnd ?? 0)}`}
                  </p>
                </>
              ) : (
                <p className="text-xs text-[var(--color-muted)]">Không đặt giới hạn ngân sách</p>
              )}
            </div>
          </div>

          {giftBox.budgetVnd !== null && (
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-tint)]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  metrics.isOverBudget ? 'bg-[#A52638]' : 'bg-[var(--color-primary)]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[var(--color-muted)]">
              {metrics.items.length === 0
                ? 'Hộp quà đang trống.'
                : metrics.sameShop
                ? `Cùng cửa hàng (${primaryShopName}) — có thể đặt chung trong một đơn.`
                : `Gồm ${metrics.shopIds.length} cửa hàng khác nhau — sẽ thanh toán riêng theo từng cửa hàng.`}
            </span>
            <button
              type="button"
              onClick={() => {
                setBudgetRaw(giftBox.budgetVnd !== null ? String(giftBox.budgetVnd) : '');
                setBudgetErr(null);
                setEditingBudget((v) => !v);
              }}
              className="font-semibold text-[var(--color-primary)] hover:underline"
            >
              {editingBudget ? 'Hủy chỉnh ngân sách' : 'Chỉnh ngân sách'}
            </button>
          </div>

          {editingBudget && (
            <form onSubmit={handleSaveBudget} className="mt-4 flex flex-wrap items-start gap-2 pt-4 border-t border-[var(--color-border)]">
              <div className="flex-1 min-w-[200px]">
                <label htmlFor="box-budget-input" className="sr-only">
                  Ngân sách hộp quà (VND)
                </label>
                <input
                  id="box-budget-input"
                  type="text"
                  inputMode="numeric"
                  value={budgetRaw}
                  onChange={(e) => setBudgetRaw(e.target.value)}
                  placeholder="Nhập VND (để trống = không giới hạn)"
                  className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
                />
                {budgetErr && <p className="mt-1 text-xs text-red-600">{budgetErr}</p>}
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
              >
                Lưu ngân sách
              </button>
            </form>
          )}
        </section>

        {/* Live Price / Stock Change Warning */}
        {(metrics.unavailableIds.length > 0 || metrics.priceChangedIds.length > 0) && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <span>
              {metrics.unavailableIds.length > 0
                ? 'Một số sản phẩm trong hộp vừa hết hàng.'
                : 'Giá sản phẩm vừa được Seller cập nhật.'}
            </span>
            <button
              type="button"
              onClick={syncGiftBoxPrices}
              className="rounded-full bg-amber-700 px-3.5 py-1.5 font-semibold text-white"
            >
              Cập nhật giá & tồn kho mới
            </button>
          </div>
        )}

        {/* Product List in Box */}
        {metrics.items.length === 0 ? (
          <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center">
            <p className="font-semibold text-[var(--color-text)]">Hộp quà chưa có sản phẩm nào.</p>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Hãy mở Tìm quà theo ngân sách hoặc chọn sản phẩm từ danh mục để thêm vào hộp.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link
                href="/qua-tang"
                className="rounded-full bg-[var(--color-primary)] px-5 py-2.5 text-xs font-semibold text-white"
              >
                Tìm quà ngay
              </Link>
              <Link
                href="/san-pham"
                className="rounded-full border border-[var(--color-border)] px-5 py-2.5 text-xs font-semibold text-[var(--color-text)]"
              >
                Xem sản phẩm
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3 mb-6">
            {metrics.items.map((item) => {
              const shop = MOCK_SHOPS.find((s) => s.id === item.shop_id);
              const saved = isWishlisted(item.id);
              return (
                <article
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-2xs"
                >
                  <Link href={`/san-pham/${item.id}`} className="shrink-0">
                    <ProductPhoto
                      productId={item.id}
                      productName={item.name}
                      imageUrl={item.thumbnail_url}
                      className="w-20 h-20 rounded-xl"
                    />
                  </Link>

                  <div className="flex-1 min-w-0">
                    <Link href={`/san-pham/${item.id}`}>
                      <h2 className="text-sm font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] line-clamp-2">
                        {item.name}
                      </h2>
                    </Link>
                    <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                      {shop?.name ?? item.shop_id} · Còn hàng
                    </p>
                    <p className="mt-1.5 text-base font-bold text-[var(--color-primary)]">
                      {formatVND(item.price_amount)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => swapGiftBoxProduct(item.id)}
                      className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-primary)]/40 transition"
                    >
                      ⇄ Đổi món này
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(item.id, item.name)}
                      aria-label={saved ? `Bỏ lưu ${item.name}` : `Lưu ${item.name}`}
                      className={`rounded-full border px-3 py-2 text-xs font-semibold ${
                        saved
                          ? 'border-[var(--color-saved)]/30 bg-[var(--color-saved-bg)] text-[var(--color-saved)]'
                          : 'border-[var(--color-border)] bg-white text-[var(--color-muted)]'
                      }`}
                    >
                      {saved ? '♥' : '♡'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeProductFromGiftBox(item.id)}
                      aria-label={`Bỏ ${item.name} khỏi hộp quà`}
                      className="rounded-full border border-[var(--color-border)] px-3 py-2 text-xs font-medium text-[var(--color-muted)] hover:text-red-600"
                    >
                      Bỏ
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Primary & Secondary Actions */}
        {metrics.items.length > 0 && (
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleSwapLastOrFirst}
                className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-3 text-sm font-semibold text-[var(--color-text)] hover:border-[var(--color-primary)]/40 transition"
              >
                ⇄ Đổi một món
              </button>
              <Link
                href="/qua-tang/thiep"
                className="flex items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-3 text-sm font-semibold text-[var(--color-text)] hover:border-[var(--color-primary)]/40 transition"
              >
                ✉ Viết thiệp đi kèm
              </Link>
            </div>

            <button
              type="button"
              onClick={handleAddBoxToCart}
              disabled={metrics.unavailableIds.length > 0 || metrics.priceChangedIds.length > 0}
              className="w-full rounded-full bg-[var(--color-primary)] px-6 py-3.5 text-sm font-bold text-white shadow-sm hover:opacity-95 transition disabled:opacity-45"
            >
              Thêm {metrics.items.length} món vào giỏ · {formatVND(metrics.totalVnd)}
            </button>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
