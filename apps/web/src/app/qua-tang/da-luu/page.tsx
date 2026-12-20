'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ProductPhoto from '@/components/noel/ProductPhoto';
import { formatVND } from '@/lib/utils';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import { useToast } from '@/components/ui/Toast';

export default function WishlistPage() {
  const {
    isDemoMode,
    activeGiftCatalog,
    wishlistIds,
    lastRemovedWishlistId,
    toggleWishlist,
    undoLastWishlistRemoval,
    addProductToGiftBox,
  } = useWebNoel();
  const { addToCart } = useWebCommerce();
  const { success, warning } = useToast();

  const savedProducts = useMemo(
    () =>
      wishlistIds
        .map((id) => activeGiftCatalog.find((p) => p.id === id))
        .filter((p): p is (typeof activeGiftCatalog)[number] => Boolean(p)),
    [wishlistIds, activeGiftCatalog]
  );

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-normal text-[var(--color-text)]">
              Sản phẩm đã lưu ({savedProducts.length})
            </h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Danh sách yêu thích tách riêng với danh sách So sánh và lưu cục bộ theo tài khoản hiện tại.
            </p>
          </div>
          <Link
            href="/qua-tang"
            className="rounded-full bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
          >
            Tìm thêm quà →
          </Link>
        </div>

        {!isDemoMode && activeGiftCatalog.length === 0 && (
          <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            Chế độ Real API: Danh sách đã lưu không tự hiển thị dữ liệu Demo khi chưa có dữ liệu sản phẩm từ Backend.
          </div>
        )}

        {lastRemovedWishlistId && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm">
            <span className="text-[var(--color-text)]">Đã bỏ sản phẩm khỏi danh sách đã lưu.</span>
            <button
              type="button"
              onClick={undoLastWishlistRemoval}
              className="font-bold text-[var(--color-primary)] hover:underline"
            >
              Hoàn tác
            </button>
          </div>
        )}

        {savedProducts.length === 0 ? (
          <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] py-16 text-center">
            <p className="font-semibold text-[var(--color-text)]">Bạn chưa lưu sản phẩm nào.</p>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Chạm vào biểu tượng trái tim trên bất kỳ sản phẩm nào để lưu lại cho mùa lễ.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex rounded-full bg-[var(--color-primary)] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Khám phá gợi ý quà tặng
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedProducts.map((product) => (
              <article
                key={product.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs"
              >
                <Link href={`/san-pham/${product.id}`} className="block">
                  <ProductPhoto
                    productId={product.id}
                    productName={product.name}
                    imageUrl={product.thumbnail_url}
                    className="aspect-square w-full"
                  />
                </Link>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <Link href={`/san-pham/${product.id}`}>
                      <h2 className="text-sm font-semibold text-[var(--color-text)] line-clamp-2 hover:text-[var(--color-primary)]">
                        {product.name}
                      </h2>
                    </Link>
                    <p className="mt-2 text-base font-bold text-[var(--color-primary)]">
                      {formatVND(product.price_amount)}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!product.in_stock}
                      onClick={() => {
                        const res = addToCart(product, 1);
                        if (res.ok && res.addedQty > 0) {
                          success(`Đã thêm "${product.name}" vào giỏ hàng`);
                        } else {
                          warning('Không thể thêm sản phẩm này vào giỏ.');
                        }
                      }}
                      className="flex-1 rounded-full bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-45"
                    >
                      + Giỏ hàng
                    </button>
                    <button
                      type="button"
                      disabled={!product.in_stock}
                      onClick={() => addProductToGiftBox(product.id)}
                      className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs font-semibold text-[var(--color-text)] disabled:opacity-45"
                    >
                      + Hộp quà
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(product.id, product.name)}
                      className="rounded-full border border-[var(--color-saved)]/25 bg-[var(--color-saved-bg)] px-3 py-2 text-xs font-semibold text-[var(--color-saved)]"
                    >
                      Bỏ lưu
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
