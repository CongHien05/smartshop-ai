'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { MOCK_VIDEO_CARDS } from '@/lib/mocks';
import VideoFeed from '@/components/video/VideoFeed';

function VideoFeedContent() {
  const searchParams = useSearchParams();
  const initialVideoId = searchParams.get('v') ?? undefined;

  return <VideoFeed videos={MOCK_VIDEO_CARDS} initialVideoId={initialVideoId} />;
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
