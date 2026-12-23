import { Suspense } from 'react';
import { readPublishedVideos } from '@/lib/api/video-feed-server';
import { readPublicResource } from '@/lib/api/public-server';
import VideoFeed from '@/components/video/VideoFeed';
import type { Shop, ShopDetail } from '@/lib/types';

type Props = { searchParams: Promise<{ v?: string | string[] }> };

async function VideoFeedContent({ searchParams }: Props) {
  const { v } = await searchParams;
  const videos = await readPublishedVideos().catch(() => null);
  if (!videos) {
    return <p role="alert" className="p-8">Không thể tải danh sách video.</p>;
  }
  const shopIds = [...new Set(videos.map((video) => video.shop_id))];
  const shopResults = await Promise.allSettled(
    shopIds.map((id) => readPublicResource<ShopDetail>(`/shops/${encodeURIComponent(id)}`))
  );
  const shops: Record<string, Shop> = {};
  shopResults.forEach((result, index) => {
    if (result.status === 'fulfilled' && result.value?.shop) {
      shops[shopIds[index]] = result.value.shop;
    }
  });
  return <VideoFeed videos={videos} shops={shops} initialVideoId={typeof v === 'string' ? v : v?.[0]} />;
}

export default function VideoFeedPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <div className="h-[100dvh] w-full bg-slate-950 flex items-center justify-center">
          <div className="w-10 h-10 border-3 border-white/20 border-t-indigo-500 rounded-full animate-spin" />
        </div>
      }
    >
      <VideoFeedContent searchParams={searchParams} />
    </Suspense>
  );
}
