import { Suspense } from 'react';
import { readPublishedVideos } from '@/lib/api/video-feed-server';
import VideoFeed from '@/components/video/VideoFeed';

type Props = { searchParams: Promise<{ v?: string | string[] }> };

async function VideoFeedContent({ searchParams }: Props) {
  const { v } = await searchParams;
  const videos = await readPublishedVideos().catch(() => null);
  if (!videos) {
    return <p role="alert" className="p-8">Không thể tải danh sách video.</p>;
  }
  return <VideoFeed videos={videos} initialVideoId={typeof v === 'string' ? v : v?.[0]} />;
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
