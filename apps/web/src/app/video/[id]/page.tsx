import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import VideoDetailWorkspace from '@/components/video/VideoDetailWorkspace';
import { MOCK_VIDEO_CARDS, MOCK_SELLER_VIDEOS, MOCK_PRODUCT_CARDS } from '@/lib/mocks';

export async function generateStaticParams() {
  return MOCK_VIDEO_CARDS.map((v) => ({ id: v.id }));
}

export default async function VideoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const video = MOCK_VIDEO_CARDS.find((v) => v.id === id) ?? MOCK_VIDEO_CARDS[0];
  const sellerVideo = MOCK_SELLER_VIDEOS.find((v) => v.id === id);
  const fallbackMap: Record<string, string[]> = {
    'vid-01': ['prod-01'],
    'vid-02': ['prod-02', 'prod-11'],
    'vid-03': ['prod-03'],
    'vid-04': ['prod-04'],
    'vid-05': ['prod-06'],
    'vid-06': ['prod-09'],
  };
  const productIds = sellerVideo?.product_ids?.length
    ? sellerVideo.product_ids
    : (fallbackMap[video.id] ?? []);
  const products = MOCK_PRODUCT_CARDS.filter((p) => productIds.includes(p.id));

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

        <VideoDetailWorkspace video={video} products={products} />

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
