'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import type { VideoCard, ProductCard, Shop } from '@/lib/types';
import { commerceApi } from '@/lib/api/commerce';
import { formatRelativeTime } from '@/lib/utils';
import VideoPlayer from './VideoPlayer';
import VideoActionRail from './VideoActionRail';
import VideoProductOverlay from './VideoProductOverlay';
import ProductBottomSheet from './ProductBottomSheet';
import VideoEvidencePanel from './VideoEvidencePanel';
import TrustLensPanel from './TrustLensPanel';
import {
  recordVideoSignal,
  toggleComparisonProduct,
} from '@/lib/recommendation-demo-engine';
import { getEvidenceForVideo, type VideoEvidenceMarker } from '@/lib/v3-fixtures';
import { getTrustLensClaimsForVideo, type TrustLensClaim } from '@/lib/trustlens-claims';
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
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [trustLensOpen, setTrustLensOpen] = useState(false);
  const [seekRequest, setSeekRequest] = useState<{ seconds: number; nonce: number } | null>(null);
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(null);
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [urlError, setUrlError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const { addToast } = useToast();
  const lastReportedSecRef = useRef<number>(0);

  const evidenceMarkers = getEvidenceForVideo(video.id);
  const trustLensClaims = getTrustLensClaimsForVideo(video.id);

  // Fetch playback URL (active video immediately; neighbor preloads with slight stagger) & refresh if expired
  useEffect(() => {
    if (!shouldLoad || urlError) return;
    const now = Date.now();
    if (playbackUrl && expiresAt > now + 15000) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      commerceApi
        .getVideoPlayback(video.id, { forceRefresh: retryNonce > 0 })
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
    }, isActive ? 0 : 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [video.id, shouldLoad, isActive, playbackUrl, expiresAt, urlError, retryNonce]);

  // Fetch linked products only for active video
  useEffect(() => {
    if (!isActive) return;
    let cancelled = false;
    commerceApi
      .getVideoProducts(video.id)
      .then((res) => {
        if (!cancelled && 'data' in res) {
          setProducts(res.data.items);
        }
      })
      .catch(() => {
        // Ignore transient product fetch error; video playback remains usable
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
                setExpiresAt(0);
                setRetryNonce((n) => n + 1);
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
            seekRequest={seekRequest}
            markers={evidenceMarkers}
            onSelectMarker={(m) => setActiveMarkerId(m.id)}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleEnded}
            onRetry={() => {
              setUrlError(false);
              setPlaybackUrl('');
              setExpiresAt(0);
              setRetryNonce((n) => n + 1);
            }}
            className="w-full h-full"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-slate-900">
            <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        )}

        {/* Top gradient + link to detail */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 to-transparent z-10" />
        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {trustLensClaims.length > 0 && (
              <button
                type="button"
                onClick={() => setTrustLensOpen(true)}
                className="px-2.5 py-1 rounded-full bg-indigo-600/85 hover:bg-indigo-500 backdrop-blur-sm text-[11px] font-semibold text-white transition border border-indigo-400/40"
              >
                Kiểm chứng thông tin ({trustLensClaims.length})
              </button>
            )}
            {evidenceMarkers.length > 0 && (
              <button
                type="button"
                onClick={() => setEvidenceOpen(true)}
                className="px-2.5 py-1 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-sm text-[11px] font-semibold text-white transition border border-white/15"
              >
                Mốc ({evidenceMarkers.length})
              </button>
            )}
            {products.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const res = toggleComparisonProduct(products[0].id);
                  if (res.limitReached) {
                    addToast('Tối đa 4 sản phẩm trong danh sách so sánh.', 'warning');
                  } else {
                    addToast(
                      res.added
                        ? `Đã lưu "${products[0].name}" vào So sánh`
                        : `Đã bỏ "${products[0].name}" khỏi So sánh`,
                      'info'
                    );
                  }
                }}
                className="px-2.5 py-1 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-sm text-[11px] font-semibold text-white transition border border-white/15"
              >
                + So sánh
              </button>
            )}
          </div>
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
                <span>@{shop?.name ?? 'Cửa hàng'}</span>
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
                shopName={shop?.name ?? 'Cửa hàng'}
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
          shopName={shop?.name ?? 'Cửa hàng'}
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

      {/* Video Evidence Sheet */}
      {evidenceOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setEvidenceOpen(false)}
          />
          <div className="relative z-10 w-full md:max-w-md bg-slate-900 border border-white/15 rounded-t-3xl md:rounded-3xl p-5 max-h-[75vh] overflow-y-auto text-white shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold">Mốc bằng chứng trong video</h3>
              <button
                type="button"
                onClick={() => setEvidenceOpen(false)}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs"
              >
                Đóng
              </button>
            </div>
            <VideoEvidencePanel
              markers={evidenceMarkers}
              activeMarkerId={activeMarkerId}
              dark={true}
              onSelectMarker={(m: VideoEvidenceMarker) => {
                setActiveMarkerId(m.id);
                setSeekRequest((prev) => ({
                  seconds: m.timestampSeconds,
                  nonce: (prev?.nonce ?? 0) + 1,
                }));
                setEvidenceOpen(false);
              }}
            />
          </div>
        </div>
      )}
      {/* TrustLens Claim Verification Sheet */}
      {trustLensOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setTrustLensOpen(false)}
          />
          <div className="relative z-10 w-full md:max-w-lg bg-slate-900 border border-white/15 rounded-t-3xl md:rounded-3xl p-5 max-h-[80vh] overflow-y-auto text-white shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-indigo-300">Kiểm chứng tuyên bố sản phẩm</span>
              <button
                type="button"
                onClick={() => setTrustLensOpen(false)}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs"
              >
                Đóng
              </button>
            </div>
            <TrustLensPanel
              claims={trustLensClaims}
              activeClaimId={activeClaimId}
              dark={true}
              onSelectClaim={(c: TrustLensClaim) => {
                setActiveClaimId(c.id);
                setSeekRequest((prev) => ({
                  seconds: c.timestampSeconds,
                  nonce: (prev?.nonce ?? 0) + 1,
                }));
                setTrustLensOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
