'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ProductPhoto from '@/components/noel/ProductPhoto';
import { MOCK_SHOPS } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import {
  evaluateGiftBoxMetrics,
  validateBudgetVndInput,
} from '@/lib/noel/gift-engine';
import {
  groupGiftBoxItemsBySeller,
  type GiftBoxBatchAddResult,
} from '@/lib/noel/gift-batch-add';

export default function GiftBoxPage() {
  const router = useRouter();
  const { cartItems } = useWebCommerce();
  const {
    isDemoMode,
    activeGiftCatalog,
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
  const [batchResult, setBatchResult] = useState<GiftBoxBatchAddResult | null>(null);

  const metrics = useMemo(
    () =>
      evaluateGiftBoxMetrics({
        productIds: giftBox.productIds,
        products: activeGiftCatalog,
        budgetVnd: giftBox.budgetVnd,
        priceSnapshot: giftBox.priceSnapshot,
      }),
    [giftBox.productIds, activeGiftCatalog, giftBox.budgetVnd, giftBox.priceSnapshot]
  );

  const sellerGroups = useMemo(
    () =>
      groupGiftBoxItemsBySeller({
        items: metrics.items,
        resolveShopName: (shopId) =>
          MOCK_SHOPS.find((s) => s.id === shopId)?.name ?? shopId,
      }),
    [metrics.items]
  );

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
    setBatchResult(null);
  }

  function handleAddBoxToCart(retryIds?: string[]) {
    const res = addGiftBoxToCart(retryIds);
    if (res.blockedReason) return;
    setBatchResult(res);

    // ONLY navigate automatically if EVERY targeted item succeeded cleanly!
    // On partial or full failure, stay right here so the user sees exact succeeded/failed lists & Retry button.
    if (res.status === 'all_succeeded' && res.succeeded.length > 0 && !retryIds) {
      router.push('/gio-hang');
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-8 lg:px-8">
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
              onClick={() => {
                undoGiftBoxChange();
                setBatchResult(null);
              }}
              className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]"
            >
              ↺ Hoàn tác
            </button>
          )}
        </div>

        {/* Real Mode honest disclosure */}
        {!isDemoMode && activeGiftCatalog.length === 0 && (
          <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            <p className="font-bold">Chế độ Real API — Hộp quà chưa khả dụng</p>
            <p className="mt-1 text-xs leading-relaxed">
              Hệ thống đang kết nối cấu hình Real API và không sử dụng dữ liệu Demo để ghép hộp quà hoặc tạo giỏ hàng. Vui lòng chờ Backend đồng bộ danh mục sản phẩm thật.
            </p>
          </div>
        )}

        {/* Smart Gift Preview Card (Layered Thumbnails + Budget Bar + Seller Summary) */}
        <section
          aria-label="Xem nhanh hộp quà"
          className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-xs mb-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            {/* Layered stacked product photos */}
            <div className="flex items-center gap-4">
              {metrics.items.length > 0 ? (
                <div className="flex items-center -space-x-4 shrink-0" aria-hidden="true">
                  {metrics.items.slice(0, 3).map((item, idx) => (
                    <div
                      key={item.id}
                      className="relative h-16 w-16 rounded-2xl border-2 border-white shadow-sm overflow-hidden transition-transform"
                      style={{
                        zIndex: 3 - idx,
                        transform: idx === 1 ? 'rotate(-3deg)' : idx === 2 ? 'rotate(3deg)' : 'none',
                      }}
                    >
                      <ProductPhoto
                        productId={item.id}
                        productName={item.name}
                        imageUrl={item.thumbnail_url}
                        className="h-16 w-16"
                        imgClassName="p-1.5"
                      />
                    </div>
                  ))}
                </div>
              ) : null}

              <div>
                <p className="text-xs font-medium text-[var(--color-muted)]">
                  Tổng giá trị hộp quà ({metrics.items.length} món)
                </p>
                <p className="mt-0.5 text-2xl sm:text-3xl font-extrabold text-[var(--color-primary)]">
                  {formatVND(metrics.totalVnd)}
                </p>
              </div>
            </div>

            <div className="sm:text-right">
              {giftBox.budgetVnd !== null ? (
                <>
                  <p className="text-xs text-[var(--color-muted)]">
                    Ngân sách:{' '}
                    <strong className="text-[var(--color-text)]">
                      {formatVND(giftBox.budgetVnd)}
                    </strong>
                  </p>
                  <p
                    className={`mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      metrics.isOverBudget
                        ? 'bg-[#FBECEE] text-[#A52638]'
                        : 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                    }`}
                  >
                    {metrics.balanceVnd === 0
                      ? 'Vừa khít ngân sách (0 ₫)'
                      : metrics.isOverBudget
                        ? `Vượt ngân sách ${formatVND(Math.abs(metrics.balanceVnd ?? 0))}`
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

          {metrics.isOverBudget && (
            <div className="mt-3 rounded-xl border border-[#A52638]/25 bg-[#FBECEE] px-3.5 py-2.5 text-xs text-[#A52638] font-medium">
              Tổng hộp quà đang vượt ngân sách {formatVND(Math.abs(metrics.balanceVnd ?? 0))}. Bạn có thể bấm “Đổi món này” để chọn phương án nhẹ hơn hoặc tăng ngân sách.
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[var(--color-muted)]">
              {metrics.items.length === 0
                ? 'Hộp quà đang trống.'
                : sellerGroups.length === 1
                  ? `Cùng 1 cửa hàng (${sellerGroups[0].shopName}) — có thể đặt chung trong một đơn.`
                  : `Gồm ${sellerGroups.length} cửa hàng khác nhau — sẽ thanh toán riêng từng cửa hàng theo quy tắc MVP.`}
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
            <form
              onSubmit={handleSaveBudget}
              className="mt-4 flex flex-wrap items-start gap-2 pt-4 border-t border-[var(--color-border)]"
            >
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
                : 'Giá sản phẩm vừa được Seller cập nhật. Bạn cần xác nhận trước khi thêm vào giỏ.'}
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

        {/* Partial / Full Batch Add Result Panel with Failed-Only Retry */}
        {batchResult && batchResult.status !== 'empty' && (
          <section
            aria-live="polite"
            className={`mb-6 rounded-2xl border p-4 space-y-3 text-xs ${
              batchResult.status === 'all_succeeded'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-amber-300 bg-amber-50 text-amber-950'
            }`}
          >
            <p className="text-sm font-bold">
              {batchResult.status === 'all_succeeded'
                ? `Đã thêm thành công ${batchResult.succeeded.length} món vào giỏ hàng.`
                : batchResult.status === 'partial'
                  ? `Thêm hộp quà thành công một phần (${batchResult.succeeded.length} thành công · ${batchResult.failed.length} chưa thêm được)`
                  : `Chưa thể thêm ${batchResult.failed.length} món vào giỏ hàng`}
            </p>

            {batchResult.succeeded.length > 0 && (
              <div className="space-y-1">
                <p className="font-semibold text-emerald-800">Đã thêm thành công:</p>
                <ul className="list-disc pl-5 space-y-0.5 text-emerald-900">
                  {batchResult.succeeded.map((s) => (
                    <li key={s.productId}>
                      {s.name} (+{s.addedQty}, hiện có {s.nextQty} trong giỏ)
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {batchResult.failed.length > 0 && (
              <div className="space-y-1">
                <p className="font-semibold text-[#A52638]">Chưa thể thêm:</p>
                <ul className="list-disc pl-5 space-y-0.5 text-[#7F1D2C]">
                  {batchResult.failed.map((f) => (
                    <li key={f.productId}>
                      <strong>{f.name}</strong> — {f.reasonMessage}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {batchResult.failed.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    handleAddBoxToCart(batchResult.failed.map((f) => f.productId))
                  }
                  className="rounded-full bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
                >
                  Thử lại {batchResult.failed.length} món chưa thêm
                </button>
              )}
              <Link
                href="/gio-hang"
                className="rounded-full border border-[var(--color-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]"
              >
                Mở giỏ hàng →
              </Link>
            </div>
          </section>
        )}

        {/* Seller-Grouped Product List in Box */}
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
          <div className="space-y-5 mb-6">
            {sellerGroups.map((group) => (
              <div
                key={group.shopId}
                className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[var(--color-surface-tint)] border-b border-[var(--color-border)]">
                  <span className="text-xs font-bold text-[var(--color-text)]">
                    Cửa hàng: {group.shopName} ({group.items.length} món)
                  </span>
                  <span className="text-xs font-bold text-[var(--color-primary)]">
                    Tạm tính shop: {formatVND(group.subtotalVnd)}
                  </span>
                </div>

                <div className="divide-y divide-[var(--color-border)]">
                  {group.items.map((item) => {
                    const saved = isWishlisted(item.id);
                    const inCartQty =
                      cartItems.find((ci) => ci.product_id === item.id)?.quantity ?? 0;
                    const priceChanged = metrics.priceChangedIds.includes(item.id);
                    return (
                      <article
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-center gap-4 p-4"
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
                            Còn hàng{inCartQty > 0 ? ` · Đang có ${inCartQty}/10 trong giỏ` : ''}
                            {priceChanged ? ' · Giá vừa thay đổi' : ''}
                          </p>
                          <p className="mt-1.5 text-base font-bold text-[var(--color-primary)]">
                            {formatVND(item.price_amount)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              swapGiftBoxProduct(item.id);
                              setBatchResult(null);
                            }}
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
                            onClick={() => {
                              removeProductFromGiftBox(item.id);
                              setBatchResult(null);
                            }}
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
              </div>
            ))}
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
              onClick={() => handleAddBoxToCart()}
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
