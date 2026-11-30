'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import type { VideoCard, ProductCard, Shop } from '@/lib/types';
import { mockApi } from '@/lib/mocks';
import { formatRelativeTime } from '@/lib/utils';
import VideoPlayer from './VideoPlayer';
import VideoActionRail from './VideoActionRail';
import VideoProductOverlay from './VideoProductOverlay';
import ProductBottomSheet from './ProductBottomSheet';
import { recordVideoSignal } from '@/lib/recommendation-demo-engine';
import { useToast } from '@/components/ui/Toast';

interface VideoFeedItemProps {
  video: VideoCard;
  shop?: Shop;
  isActive: boolean;
  shouldLoad: boolean;
  onSwipeNext?: () => void;
  onSwipePrev?: () => void;
}

export default function VideoFeedItem({
  video,
  shop,
  isActive,
  shouldLoad,
}: VideoFeedItemProps) {
  const [playbackUrl, setPlaybackUrl] = useState<string>('');
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [products, setProducts] = useState<ProductCard[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [urlError, setUrlError] = useState(false);
  const { addToast } = useToast();
  const lastReportedSecRef = useRef<number>(0);

  // Fetch playback URL (only when active or preloading next) & refresh if expired
  useEffect(() => {
    if (!shouldLoad) return;
    const now = Date.now();
    if (playbackUrl && expiresAt > now + 15000) return;

    let cancelled = false;
    mockApi
      .getVideoPlayback(video.id)
      .then((res) => {
        if (cancelled) return;
        if ('data' in res && res.data.url) {
          setPlaybackUrl(res.data.url);
          setExpiresAt(new Date(res.data.expires_at).getTime());
          setUrlError(false);
        } else {
          setUrlError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setUrlError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [video.id, shouldLoad, playbackUrl, expiresAt]);

  // Fetch linked products
  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    mockApi.getVideoProducts(video.id).then((res) => {
      if (!cancelled && 'data' in res) {
        setProducts(res.data.items);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [video.id, shouldLoad]);

  // Track skip if user leaves video quickly (< 3s)
  const wasActiveRef = useRef(false);
  useEffect(() => {
    if (wasActiveRef.current && !isActive) {
      if (lastReportedSecRef.current > 0 && lastReportedSecRef.current < 3) {
        recordVideoSignal({
          videoId: video.id,
          type: 'skip',
          watchSeconds: lastReportedSecRef.current,
        });
      }
    }
    wasActiveRef.current = isActive;
  }, [isActive, video.id]);

  const handleTimeUpdate = (currentTime: number, duration: number) => {
    // Throttle signal recording to every ~2 seconds
    if (Math.floor(currentTime) - Math.floor(lastReportedSecRef.current) >= 2) {
      lastReportedSecRef.current = currentTime;
      recordVideoSignal({
        videoId: video.id,
        type: 'watch_progress',
        watchSeconds: currentTime,
        durationSeconds: duration,
      });
    }
  };

  const handleEnded = () => {
    recordVideoSignal({
      videoId: video.id,
      type: 'watch_complete',
    });
  };

  const handleLike = () => {
    recordVideoSignal({
      videoId: video.id,
      type: 'like',
    });
  };

  const handleProductClick = (product: ProductCard) => {
    recordVideoSignal({
      videoId: video.id,
      type: 'product_click',
      productId: product.id,
    });
  };

  return (
    <div className="relative h-full w-full flex items-center justify-center snap-start snap-always">
      {/* 9:16 Video Frame */}
      <div className="relative w-full h-full md:h-[calc(100vh-4rem)] md:max-h-[820px] md:w-auto md:aspect-[9/16] bg-slate-950 md:rounded-3xl overflow-hidden shadow-2xl border border-white/10">
        {urlError ? (
          <div className="h-full w-full flex flex-col items-center justify-center text-white p-6 text-center">
            <p className="text-sm font-semibold">Không thể tải luồng phát video</p>
            <button
              onClick={() => {
                setUrlError(false);
                setPlaybackUrl('');
              }}
              className="mt-3 px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-medium transition"
            >
              Thử tải lại
            </button>
          </div>
        ) : playbackUrl ? (
          <VideoPlayer
            src={playbackUrl}
            isActive={isActive}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleEnded}
            className="w-full h-full"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-slate-900">
            <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        )}

        {/* Top gradient + link to detail */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 to-transparent z-10" />
        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between">
          <span className="px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm text-[10px] font-semibold text-white/90 border border-white/10">
            Video Demo
          </span>
          <Link
            href={`/video/${video.id}`}
            className="px-2.5 py-1 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-sm text-[11px] font-medium text-white transition border border-white/10"
          >
            Chi tiết →
          </Link>
        </div>

        {/* Bottom Info & Product Overlay (inside video frame, above player controls) */}
        <div className="absolute inset-x-0 bottom-14 z-20 px-3.5 pb-2 pointer-events-none flex flex-col gap-2.5">
          {/* Action Rail on Mobile / Inside Right */}
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1 pointer-events-auto">
              <Link
                href={`/cua-hang/${video.shop_id}`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-white hover:text-indigo-300 transition drop-shadow"
              >
                <span>@{shop?.name ?? 'SmartShop Seller'}</span>
                <span className="text-[10px] font-normal text-white/60">
                  · {formatRelativeTime(video.published_at)}
                </span>
              </Link>
              {video.caption && (
                <p className="mt-1 text-xs text-white/95 leading-relaxed line-clamp-2 drop-shadow">
                  {video.caption}
                </p>
              )}
            </div>

            {/* Mobile/Compact Action Rail */}
            <div className="pointer-events-auto md:hidden shrink-0">
              <VideoActionRail
                shopName={shop?.name ?? 'Shop'}
                shopId={video.shop_id}
                onLike={handleLike}
                onShare={() => addToast('Đã sao chép liên kết video', 'success')}
                productCount={products.length}
                onShowProducts={() => setSheetOpen(true)}
              />
            </div>
          </div>

          {/* Linked Product Preview Card */}
          {products.length > 0 && (
            <div className="pointer-events-auto">
              <VideoProductOverlay
                products={products}
                onOpenSheet={() => setSheetOpen(true)}
                onProductClick={handleProductClick}
              />
            </div>
          )}
        </div>
      </div>

      {/* Desktop Right Action Rail (outside video frame) */}
      <div className="hidden md:flex flex-col justify-end ml-4 pb-8 h-[calc(100vh-4rem)] max-h-[820px]">
        <VideoActionRail
          shopName={shop?.name ?? 'Shop'}
          shopId={video.shop_id}
          onLike={handleLike}
          onShare={() => addToast('Đã sao chép liên kết video', 'success')}
          productCount={products.length}
          onShowProducts={() => setSheetOpen(true)}
        />
      </div>

      {/* Product Bottom Sheet / Modal */}
      <ProductBottomSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        products={products}
        shopName={shop?.name}
        onProductClick={handleProductClick}
      />
    </div>
  );
}
