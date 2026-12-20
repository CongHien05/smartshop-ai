'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import type { Page, VideoCard } from '@/lib/types';
import VideoFeed from '@/components/video/VideoFeed';

function VideoFeedContent() {
  const searchParams = useSearchParams();
  const initialVideoId = searchParams.get('v') ?? undefined;

  const { data, error, loading } = useBusinessQuery<Page<VideoCard>>('/videos/feed');
  if (!data) return <p role={error ? 'alert' : 'status'} className="p-8">{error ?? (loading ? 'Đang tải video…' : 'Chưa có video.')}</p>;
  return <VideoFeed videos={data.items} initialVideoId={initialVideoId} />;
}

export default function VideoFeedPage() {
  return (
    <Suspense
      fallback={
        <div className="h-[100dvh] w-full bg-slate-950 flex items-center justify-center">
          <div className="w-10 h-10 border-3 border-white/20 border-t-indigo-500 rounded-full animate-spin" />
        </div>
      }
    >
      <VideoFeedContent />
    </Suspense>
  );
}
