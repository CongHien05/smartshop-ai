'use client';

import React, { useEffect, useState } from 'react';
import { commerceApi } from '@/lib/api/commerce';
import VideoPlayer from './VideoPlayer';

export default function VideoDetailPlayer({ videoId }: { videoId: string }) {
  const [url, setUrl] = useState<string>('');
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    commerceApi
      .getVideoPlayback(videoId)
      .then((res) => {
        if (cancelled) return;
        if ('data' in res && res.data.url) {
          setUrl(res.data.url);
        } else {
          setError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  if (error) {
    return (
      <div className="bg-slate-900 rounded-2xl aspect-[9/16] max-h-[70vh] flex items-center justify-center text-white text-sm">
        Không thể tải luồng phát video.
      </div>
    );
  }

  if (!url) {
    return (
      <div className="bg-slate-900 rounded-2xl aspect-[9/16] max-h-[70vh] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="bg-black rounded-2xl overflow-hidden aspect-[9/16] max-h-[70vh] w-full max-w-[420px] mx-auto shadow-xl">
      <VideoPlayer src={url} isActive={true} className="w-full h-full" />
    </div>
  );
}
