import { Suspense } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import VideoDetailWorkspace from '@/components/video/VideoDetailWorkspace';
import { readPublicResource } from '@/lib/api/public-server';
import type { Page, ProductCard, VideoCard } from '@/lib/types';

async function VideoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let feed: Page<VideoCard> | null = null;
  let linked: Page<ProductCard> | null = null;
  let loadError: string | null = null;

  try {
    [feed, linked] = await Promise.all([
      readPublicResource<Page<VideoCard>>('/videos/feed'),
      readPublicResource<Page<ProductCard>>(`/videos/${encodeURIComponent(id)}/products`),
    ]);
  } catch (cause) {
    const isTimeout =
      cause instanceof Error &&
      (cause.name === 'TimeoutError' || cause.name === 'AbortError' || /timeout|aborted/i.test(cause.message));
    loadError = isTimeout
      ? 'Máy chủ phản hồi quá thời gian chờ khi tải video. Vui lòng thử lại.'
      : 'Không thể tải thông tin video lúc này. Vui lòng thử lại sau.';
  }

  if (loadError) {
    return (
      <div className="flex flex-col min-h-screen bg-[var(--color-bg)]">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div role="alert" className="max-w-md w-full rounded-2xl border border-red-200 bg-white p-6 text-center shadow-xs">
            <h1 className="text-lg font-bold text-slate-900">Tạm thời không tải được video</h1>
            <p className="mt-2 text-sm text-slate-600">{loadError}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href={`/video/${encodeURIComponent(id)}`}
                className="inline-flex min-h-10 items-center px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition"
              >
                Thử lại
              </Link>
              <Link
                href="/video"
                className="inline-flex min-h-10 items-center px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition"
              >
                Quay lại Video Feed
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const video = feed?.items.find((entry) => entry.id === id);
  const products = linked?.items ?? [];

  if (!video) {
    return (
      <div className="flex flex-col min-h-screen bg-[var(--color-bg)]">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="text-center">
            <p className="text-[var(--color-muted)] mb-4">Video không tồn tại hoặc không nằm trong trang feed công khai đầu tiên.</p>
            <Link href="/video" className="text-indigo-600 font-semibold hover:underline">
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
          <Link href="/" className="hover:text-indigo-600 transition-colors">Trang chủ</Link>
          <span>/</span>
          <Link href="/video" className="hover:text-indigo-600 transition-colors">Video mua sắm</Link>
          <span>/</span>
          <span className="text-[var(--color-text)] line-clamp-1">{video.caption ?? 'Video'}</span>
        </nav>

        <VideoDetailWorkspace video={video} products={products} />

        <div className="mt-8">
          <Link
            href="/video"
            className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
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
