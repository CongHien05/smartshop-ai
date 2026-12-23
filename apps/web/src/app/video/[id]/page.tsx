import { Suspense } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import VideoDetailWorkspace from '@/components/video/VideoDetailWorkspace';
import { readPublicResource } from '@/lib/api/public-server';
import { readPublishedVideos } from '@/lib/api/video-feed-server';
import type { Page, ProductCard, ShopDetail } from '@/lib/types';

async function VideoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [feed, linked] = await Promise.all([
    readPublishedVideos(id),
    readPublicResource<Page<ProductCard>>(`/videos/${encodeURIComponent(id)}/products`),
  ]);
  const video = feed.find((entry) => entry.id === id);
  const products = linked?.items ?? [];
  const shop = video ? await readPublicResource<ShopDetail>(`/shops/${encodeURIComponent(video.shop_id)}`) : null;

  if (!video) {
    return (
      <div className="flex flex-col min-h-screen bg-[var(--color-bg)]">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-[var(--color-muted)] mb-4">Video không tồn tại.</p>
            <Link href="/video" className="text-indigo-600 hover:underline">
              ← Quay lại danh sách video
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[var(--color-bg)]">
      <Header />

      <main className="max-w-5xl mx-auto w-full px-4 py-8">
        <nav className="flex items-center gap-2 text-sm text-[var(--color-muted)] mb-6">
          <Link href="/" className="hover:text-indigo-600 transition-colors">
            Trang chủ
          </Link>
          <span>/</span>
          <Link href="/video" className="hover:text-indigo-600 transition-colors">
            Video mua sắm
          </Link>
          <span>/</span>
          <span className="text-[var(--color-text)] line-clamp-1">{video.caption}</span>
        </nav>

        <VideoDetailWorkspace video={video} products={products} shopName={shop?.shop?.name} />

        <div className="mt-8">
          <Link
            href="/video"
            className="inline-flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-800 transition-colors"
          >
            ← Quay lại feed video
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function Page(props: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<p className="p-8" role="status">Đang tải…</p>}><VideoDetailPage {...props} /></Suspense>;
}
