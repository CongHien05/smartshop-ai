import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_VIDEO_CARDS, MOCK_SELLER_VIDEOS, MOCK_PRODUCT_CARDS } from '@/lib/mocks';
import { formatDate, formatDuration } from '@/lib/utils';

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
  const products = sellerVideo
    ? MOCK_PRODUCT_CARDS.filter((p) => sellerVideo.product_ids.includes(p.id))
    : [];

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
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-[var(--color-muted)] mb-6">
          <Link href="/" className="hover:text-indigo-600 transition-colors">Trang chủ</Link>
          <span>/</span>
          <Link href="/video" className="hover:text-indigo-600 transition-colors">Video mua sắm</Link>
          <span>/</span>
          <span className="text-[var(--color-text)] line-clamp-1">{video.caption}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Video player */}
          <div className="lg:col-span-2">
            <div className="bg-black rounded-2xl overflow-hidden aspect-[9/16] max-h-[70vh] flex flex-col items-center justify-center relative">
              {/* Demo placeholder */}
              <div className="absolute inset-0 bg-gradient-to-b from-gray-900/80 via-gray-900/60 to-gray-900/90" />
              <div className="relative z-10 text-center px-6">
                <div className="w-20 h-20 rounded-full bg-white/10 flex items-center justify-center mx-auto mb-4 border-2 border-white/20">
                  <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
                <p className="text-white font-semibold text-lg mb-2">{video.caption}</p>
                <p className="text-white/60 text-sm">
                  Demo — Video thực chưa khả dụng
                </p>
                {video.duration_ms && (
                  <p className="text-white/40 text-xs mt-1">
                    Thời lượng: {formatDuration((video.duration_ms ?? 0) / 1000)}
                  </p>
                )}
              </div>
            </div>

            {/* Video info */}
            <div className="mt-4 bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
              <h1 className="text-xl font-bold text-[var(--color-text)] mb-2">{video.caption}</h1>
              <div className="flex flex-wrap gap-4 text-sm text-[var(--color-muted)]">
                <span className="flex items-center gap-1.5">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                  </svg>
                  {video.shop_id}
                </span>
                {video.published_at && (
                  <span className="flex items-center gap-1.5">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    {formatDate(video.published_at)}
                  </span>
                )}
                {video.duration_ms && (
                  <span className="flex items-center gap-1.5">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {formatDuration((video.duration_ms ?? 0) / 1000)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Products sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 sticky top-24">
              <h2 className="font-semibold text-[var(--color-text)] mb-4 flex items-center gap-2">
                <svg className="w-5 h-5 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                </svg>
                Sản phẩm trong video ({products.length})
              </h2>

              {products.length === 0 ? (
                <p className="text-sm text-[var(--color-muted)] text-center py-6">
                  Chưa có sản phẩm liên kết
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {products.map((p) => (
                    <Link
                      key={p.id}
                      href={`/san-pham/${p.id}`}
                      className="flex gap-3 p-3 rounded-xl hover:bg-indigo-50 transition-colors border border-gray-100 hover:border-indigo-200"
                    >
                      <div className="w-14 h-14 rounded-lg bg-indigo-50 flex items-center justify-center flex-shrink-0">
                        <span className="text-xl font-bold text-indigo-400">
                          {p.name.charAt(0)}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[var(--color-text)] line-clamp-2 leading-tight">
                          {p.name}
                        </p>
                        <p className="text-sm font-bold text-indigo-600 mt-1">
                          {Number(p.price_amount).toLocaleString('vi-VN')}₫
                        </p>
                        <span className={`inline-block text-xs px-2 py-0.5 rounded-full mt-1 ${
                          p.in_stock ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                        }`}>
                          {p.in_stock ? 'Còn hàng' : 'Hết hàng'}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100">
                <Link
                  href={`/cua-hang/${video.shop_id}`}
                  className="flex items-center justify-center gap-2 w-full py-2.5 bg-indigo-50 text-indigo-700 rounded-xl text-sm font-medium hover:bg-indigo-100 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  Xem cửa hàng
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Back link */}
        <div className="mt-8">
          <Link href="/video" className="inline-flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-800 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Quay lại danh sách video
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
