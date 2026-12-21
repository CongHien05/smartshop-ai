'use client';

import { useMemo, useState } from 'react';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { commerceApi } from '@/lib/api/commerce';
import { formatShopFallbackName, useShopDirectory } from '@/lib/api/shop-directory';
import { Button, Badge, Dialog } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { formatVND } from '@/lib/utils';
import type { ProductCard, VideoCard, Page } from '@/lib/types';

import { AdminReviews } from '@/components/ui/ProductReviews';

type Tab = 'products' | 'videos' | 'reviews';

export default function AdminContentPage() {
  const [tab, setTab] = useState<Tab>('products');
  const productsResult = useBusinessQuery<Page<ProductCard>>('/products');
  const [updatedProducts, setProducts] = useState<ProductCard[]>();
  const products = useMemo(() => updatedProducts ?? productsResult.data?.items ?? [], [updatedProducts, productsResult.data]);
  const videosResult = useBusinessQuery<Page<VideoCard>>('/videos/feed');
  const [updatedVideos, setVideos] = useState<VideoCard[]>();
  const videos = useMemo(() => updatedVideos ?? videosResult.data?.items ?? [], [updatedVideos, videosResult.data]);
  const shopDirectory = useShopDirectory(
    useMemo(() => [...products.map((p) => p.shop_id), ...videos.map((v) => v.shop_id)], [products, videos])
  );
  const [hideDialog, setHideDialog] = useState<{ type: Exclude<Tab, 'reviews'>; id: string } | null>(null);
  const [processing, setProcessing] = useState(false);
  const { addToast: showToast } = useToast();

  const handleHide = async () => {
    if (!hideDialog) return;
    setProcessing(true);
    try {
      await commerceApi.patchAdminContentVisibility(hideDialog.id, hideDialog.type === 'products' ? 'product' : 'video', false);
      if (hideDialog.type === 'products') {
        setProducts(products.filter((p) => p.id !== hideDialog.id));
      } else {
        setVideos(videos.filter((v) => v.id !== hideDialog.id));
      }
      showToast('Đã ẩn nội dung.', 'success');
    } catch {
      showToast('Có lỗi xảy ra.', 'error');
    } finally {
      setProcessing(false);
      setHideDialog(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Kiểm duyệt nội dung</h1>
        <p className="text-sm text-[var(--color-muted)] mt-1">Ẩn sản phẩm, video hoặc đánh giá vi phạm</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-6 w-fit">
        {[
          { key: 'products' as Tab, label: 'Sản phẩm' },
          { key: 'videos' as Tab, label: 'Video' },
          { key: 'reviews' as Tab, label: 'Đánh giá' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              tab === t.key
                ? 'bg-white text-[var(--color-text)] shadow-sm'
                : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Products tab */}
      {tab === 'products' && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">
                  <th className="px-6 py-3 text-left">Sản phẩm</th>
                  <th className="px-6 py-3 text-left">Cửa hàng</th>
                  <th className="px-6 py-3 text-right">Giá</th>
                  <th className="px-6 py-3 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-12 text-center text-[var(--color-muted)]">
                      Không có sản phẩm nào.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-medium text-[var(--color-text)] line-clamp-1">{p.name}</p>
                      </td>
                      <td className="px-6 py-4 text-[var(--color-muted)]">{formatShopFallbackName(p.shop_id, shopDirectory[p.shop_id]?.name)}</td>
                      <td className="px-6 py-4 text-right font-semibold text-indigo-600">
                        {formatVND(p.price_amount)}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setHideDialog({ type: 'products', id: p.id })}
                        >
                          Ẩn
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Videos tab */}
      {tab === 'videos' && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">
                  <th className="px-6 py-3 text-left">Video</th>
                  <th className="px-6 py-3 text-left">Cửa hàng</th>
                  <th className="px-6 py-3 text-left">Trạng thái</th>
                  <th className="px-6 py-3 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {videos.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-12 text-center text-[var(--color-muted)]">
                      Không có video nào.
                    </td>
                  </tr>
                ) : (
                  videos.map((v) => (
                    <tr key={v.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-medium text-[var(--color-text)] line-clamp-1">{v.caption}</p>
                      </td>
                      <td className="px-6 py-4 text-[var(--color-muted)]">{formatShopFallbackName(v.shop_id, shopDirectory[v.shop_id]?.name)}</td>
                      <td className="px-6 py-4">
                        <Badge variant={'default'}>
                          Công khai
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setHideDialog({ type: 'videos', id: v.id })}
                        >
                          Ẩn
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'reviews' && <AdminReviews />}

      {/* Confirm dialog */}
      <Dialog
        open={!!hideDialog}
        onClose={() => setHideDialog(null)}
        title="Xác nhận ẩn nội dung"
      >
        <p className="text-sm text-[var(--color-muted)] mb-6">
          Bạn có chắc muốn ẩn{' '}
          {hideDialog?.type === 'products' ? 'sản phẩm' : 'video'} này? Nội dung sẽ không hiển thị với người dùng.
        </p>
        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={() => setHideDialog(null)} disabled={processing}>
            Hủy
          </Button>
          <Button variant="danger" onClick={handleHide} loading={processing}>
            Ẩn nội dung
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
