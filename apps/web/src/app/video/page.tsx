'use client';

import React, { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { DEMO_MODE, MOCK_SELLER_VIDEOS, MOCK_VIDEO_CARDS } from '@/lib/mocks';
import { buildWebPulseFeed } from '@/lib/pulse/pulse-media';
import VideoFeed from '@/components/video/VideoFeed';

function VideoFeedContent() {
  const searchParams = useSearchParams();
  const initialVideoId = searchParams.get('v') ?? undefined;
  const rawTime = searchParams.get('t');
  const parsedTime = rawTime !== null ? Number(rawTime) : undefined;
  const initialSeekSec =
    parsedTime !== undefined && Number.isFinite(parsedTime) && parsedTime >= 0
      ? parsedTime
      : undefined;
  const initialReq = searchParams.get('req') ?? undefined;
  const initialTab = searchParams.get('tab') === 'liked' ? 'liked' : 'for_you';

  const feedVideos = useMemo(() => {
    const hiddenVideoIds = MOCK_SELLER_VIDEOS.filter(
      (v) => !v.is_public || v.moderation_hidden
    ).map((v) => v.id);
    return buildWebPulseFeed({
      baseVideos: MOCK_VIDEO_CARDS,
      hiddenVideoIds,
      isDemoMode: DEMO_MODE,
    });
  }, []);

  return (
    <VideoFeed
      videos={feedVideos}
      initialVideoId={initialVideoId}
      initialSeekSec={initialSeekSec}
      initialReq={initialReq}
      initialTab={initialTab}
    />
  );
}

export default function VideoFeedPage() {
  return (
    <Suspense
      fallback={
        <div className="h-[100dvh] w-full bg-[#08090D] flex items-center justify-center">
          <div className="w-10 h-10 border-2 border-white/15 border-t-[#D1FF51] rounded-full animate-spin" />
        </div>
      }
    >
      <VideoFeedContent />
    </Suspense>
  );
}
