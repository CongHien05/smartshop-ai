'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import type { VideoCard, ProductCard, Shop } from '@/lib/types';
import { commerceApi, invalidateVideoPlaybackCache } from '@/lib/api/commerce';
import { formatShopFallbackName } from '@/lib/api/shop-directory';
import { useAuth } from '@/components/auth/AuthProvider';
import { DEMO_MODE } from '@/lib/mocks';
import {
  addVideoBookmark,
  getSavedVideoPosition,
  readScopedLocalState,
  removeVideoBookmark,
  saveVideoPosition,
  toggleLikedVideo,
} from '@/lib/local-preferences';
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
import { formatTimestampMmSs, getEvidenceForVideo } from '@/lib/v3-fixtures';
import { getTrustLensClaimsForVideo } from '@/lib/trustlens-claims';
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
  const { profile } = useAuth();
  const ownerScope = profile?.id ?? 'guest';

  const [playbackUrl, setPlaybackUrl] = useState<string>('');
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [products, setProducts] = useState<ProductCard[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [trustLensOpen, setTrustLensOpen] = useState(false);
  const [seekRequest, setSeekRequest] = useState<{ seconds: number; nonce: number } | null>(() => {
    const saved = getSavedVideoPosition(ownerScope, video.id);
    return saved > 1 ? { seconds: saved, nonce: 1 } : null;
  });
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(null);
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [urlError, setUrlError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [liked, setLiked] = useState(false);
  const [pinnedSec, setPinnedSec] = useState<number | null>(null);
  const [heartBurst, setHeartBurst] = useState<{ x: number; y: number; key: number } | null>(null);

  const { addToast } = useToast();
  const lastReportedSecRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });

  const evidenceMarkers = DEMO_MODE ? getEvidenceForVideo(video.id) : [];
  const trustLensClaims = DEMO_MODE ? getTrustLensClaimsForVideo(video.id) : [];
  const resolvedShopName = formatShopFallbackName(video.shop_id, shop?.name);

  useEffect(() => {
    const timer = setTimeout(() => {
      const state = readScopedLocalState(ownerScope);
      setLiked(state.likedVideoIds.includes(video.id));
      const existingPin = state.videoBookmarks.find((b) => b.videoId === video.id);
      setPinnedSec(existingPin ? existingPin.seconds : null);
    }, 0);
    return () => clearTimeout(timer);
  }, [ownerScope, video.id]);

  // Fetch playback URL (deduplicated & TTL cached — BUG-22)
  useEffect(() => {
    if (!shouldLoad) return;
    const now = Date.now();
    if (playbackUrl && expiresAt > now + 15000 && retryNonce === 0) return;

    let cancelled = false;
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

    return () => {
      cancelled = true;
    };
  }, [video.id, shouldLoad, playbackUrl, expiresAt, retryNonce]);

  // Fetch linked products (deduplicated)
  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    commerceApi
      .getVideoProducts(video.id)
      .then((res) => {
        if (!cancelled && 'data' in res) {
          setProducts(res.data.items);
        }
      })
      .catch(() => {
        // Non-fatal: keep empty product list
      });
    return () => {
      cancelled = true;
    };
  }, [video.id, shouldLoad]);

  // Save current video position when leaving/inactive so returning restores position
  const wasActiveRef = useRef(false);
  useEffect(() => {
    if (wasActiveRef.current && !isActive) {
      if (currentTimeRef.current > 0.5) {
        saveVideoPosition(ownerScope, video.id, currentTimeRef.current);
      }
      if (lastReportedSecRef.current > 0 && lastReportedSecRef.current < 3) {
        recordVideoSignal({
          videoId: video.id,
          type: 'skip',
          watchSeconds: lastReportedSecRef.current,
        });
      }
    }
    wasActiveRef.current = isActive;
  }, [isActive, video.id, ownerScope]);

  const handleTimeUpdate = useCallback(
    (currentTime: number, duration: number) => {
      currentTimeRef.current = currentTime;
      if (Math.floor(currentTime) - Math.floor(lastReportedSecRef.current) >= 2) {
        lastReportedSecRef.current = currentTime;
        saveVideoPosition(ownerScope, video.id, currentTime);
        recordVideoSignal({
          videoId: video.id,
          type: 'watch_progress',
          watchSeconds: currentTime,
          durationSeconds: duration,
        });
      }
    },
    [ownerScope, video.id]
  );

  const handleEnded = useCallback(() => {
    recordVideoSignal({ videoId: video.id, type: 'watch_complete' });
  }, [video.id]);

  const handleLikeToggle = useCallback(
    (forceLike?: boolean) => {
      const next = toggleLikedVideo(ownerScope, video.id, forceLike);
      setLiked(next);
      if (next) {
        recordVideoSignal({ videoId: video.id, type: 'like' });
      }
    },
    [ownerScope, video.id]
  );

  const handlePinMoment = useCallback(() => {
    const sec = Math.floor(currentTimeRef.current);
    if (pinnedSec !== null && Math.abs(pinnedSec - sec) <= 2) {
      removeVideoBookmark(ownerScope, video.id, pinnedSec);
      setPinnedSec(null);
      addToast('Đã bỏ ghim khoảnh khắc video.', 'info');
      return;
    }
    addVideoBookmark(ownerScope, video.id, sec, video.caption ?? 'Khoảnh khắc đã ghim');
    setPinnedSec(sec);
    addToast(`Đã ghim khoảnh khắc tại ${formatTimestampMmSs(sec)} (lưu trên thiết bị).`, 'success');
  }, [ownerScope, video.id, video.caption, pinnedSec, addToast]);

  const handleVideoSurfaceDoubleTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input')) return;
    const now = Date.now();
    const dt = now - lastTapRef.current.time;
    const dx = Math.abs(e.clientX - lastTapRef.current.x);
    const dy = Math.abs(e.clientY - lastTapRef.current.y);
    if (dt > 0 && dt < 280 && dx < 45 && dy < 45) {
      const rect = e.currentTarget.getBoundingClientRect();
      handleLikeToggle(true);
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        setHeartBurst({ x: e.clientX - rect.left, y: e.clientY - rect.top, key: now });
        setTimeout(() => setHeartBurst((cur) => (cur?.key === now ? null : cur)), 680);
      }
      lastTapRef.current = { time: 0, x: 0, y: 0 };
    } else {
      lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
    }
  };

  const handleProductClick = (product: ProductCard) => {
    if (currentTimeRef.current > 0.5) {
      saveVideoPosition(ownerScope, video.id, currentTimeRef.current);
    }
    recordVideoSignal({
      videoId: video.id,
      type: 'product_click',
      productId: product.id,
    });
  };

  const handleRetryPlayback = () => {
    invalidateVideoPlaybackCache(video.id);
    setUrlError(false);
    setPlaybackUrl('');
    setRetryNonce((n) => n + 1);
  };

  const playerActive = isActive && !sheetOpen && !evidenceOpen && !trustLensOpen;

  return (
    <div className="relative h-full w-full flex items-center justify-center snap-start snap-always">
      {/* 9:16 Video Frame */}
      <div
        onClick={handleVideoSurfaceDoubleTap}
        className="relative w-full h-full md:h-[calc(100vh-4rem)] md:max-h-[820px] md:w-auto md:aspect-[9/16] bg-[#08090D] md:rounded-3xl overflow-hidden shadow-2xl border border-white/10"
      >
        {urlError ? (
          <div className="h-full w-full flex flex-col items-center justify-center text-white p-6 text-center bg-slate-950">
            <p className="text-sm font-semibold">Không thể tải luồng phát video</p>
            <p className="text-xs text-white/60 mt-1">Kết nối mạng gián đoạn hoặc liên kết phát tạm hết hạn.</p>
            <button
              type="button"
              onClick={handleRetryPlayback}
              className="mt-4 min-h-10 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold transition"
            >
              Thử tải lại
            </button>
          </div>
        ) : playbackUrl ? (
          <VideoPlayer
            src={playbackUrl}
            isActive={playerActive}
            seekRequest={seekRequest}
            markers={evidenceMarkers}
            onSelectMarker={(m) => setActiveMarkerId(m.id)}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleEnded}
            className="w-full h-full"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-slate-950">
            <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        )}

        {/* Pulse Double-Tap Heart Burst Animation */}
        {heartBurst && (
          <div
            key={heartBurst.key}
            aria-hidden="true"
            style={{ left: heartBurst.x - 32, top: heartBurst.y - 32 }}
            className="pointer-events-none absolute z-30 w-16 h-16 flex items-center justify-center animate-ping"
          >
            <svg className="w-14 h-14 text-rose-500 drop-shadow-lg" fill="currentColor" viewBox="0 0 24 24">
              <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </div>
        )}

        {/* Adaptive Top & Bottom Dark Gradient Scrims (guarantees WCAG AA contrast even on white videos — BUG-07) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 via-black/30 to-transparent z-10" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/90 via-black/55 to-transparent z-10" />

        {/* Secondary top pills — positioned below mobile top bar (top-14 lg:top-3) to prevent overlap on 390px! */}
        <div className="absolute top-14 lg:top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            {trustLensClaims.length > 0 && (
              <button
                type="button"
                onClick={() => setTrustLensOpen(true)}
                className="px-2.5 py-1 rounded-full bg-indigo-600/90 hover:bg-indigo-500 backdrop-blur-md text-[11px] font-semibold text-white transition border border-indigo-400/40 shadow"
              >
                TrustLens ({trustLensClaims.length})
              </button>
            )}
            {evidenceMarkers.length > 0 && (
              <button
                type="button"
                onClick={() => setEvidenceOpen(true)}
                className="px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md text-[11px] font-semibold text-white transition border border-white/20 shadow"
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
                className="px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md text-[11px] font-semibold text-white transition border border-white/20 shadow"
              >
                + So sánh
              </button>
            )}
          </div>
          <Link
            href={`/video/${video.id}`}
            className="pointer-events-auto px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md text-[11px] font-semibold text-white transition border border-white/20 shadow"
          >
            Chi tiết →
          </Link>
        </div>

        {/* Bottom Info & Product Overlay (inside dark scrim, above player controls) */}
        <div className="absolute inset-x-0 bottom-16 lg:bottom-14 z-20 px-3.5 pb-2 pointer-events-none flex flex-col gap-2.5">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1 pointer-events-auto">
              <Link
                href={`/cua-hang/${video.shop_id}`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-white hover:text-indigo-200 transition drop-shadow"
              >
                <span className="truncate">@{resolvedShopName}</span>
                <span className="text-[10px] font-normal text-white/80 shrink-0">
                  · {formatRelativeTime(video.published_at)}
                </span>
              </Link>
              {video.caption && (
                <p className="mt-1 text-xs text-white leading-relaxed line-clamp-2 drop-shadow">
                  {video.caption}
                </p>
              )}
            </div>

            {/* Mobile Action Rail */}
            <div className="pointer-events-auto md:hidden shrink-0">
              <VideoActionRail
                shopName={resolvedShopName}
                shopId={video.shop_id}
                liked={liked}
                onLike={() => handleLikeToggle()}
                pinnedLabel={pinnedSec !== null ? formatTimestampMmSs(pinnedSec) : null}
                onPin={handlePinMoment}
                onShare={() => addToast('Đã sao chép liên kết video', 'success')}
                productCount={products.length}
                onShowProducts={() => setSheetOpen(true)}
              />
            </div>
          </div>

          {/* Product Quick Overlay Card */}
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

      {/* Desktop Action Rail (beside 9:16 frame) */}
      <div className="hidden md:flex ml-4 self-end mb-16">
        <VideoActionRail
          shopName={resolvedShopName}
          shopId={video.shop_id}
          liked={liked}
          onLike={() => handleLikeToggle()}
          pinnedLabel={pinnedSec !== null ? formatTimestampMmSs(pinnedSec) : null}
          onPin={handlePinMoment}
          onShare={() => addToast('Đã sao chép liên kết video', 'success')}
          productCount={products.length}
          onShowProducts={() => setSheetOpen(true)}
        />
      </div>

      {/* Product Bottom Sheet */}
      <ProductBottomSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        products={products}
        shopName={resolvedShopName}
        onProductClick={handleProductClick}
      />

      {/* Evidence Sheet (Demo only) */}
      {DEMO_MODE && evidenceOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setEvidenceOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label="Bằng chứng trong video" className="relative z-10 w-full md:max-w-md bg-white text-slate-900 rounded-t-3xl md:rounded-3xl shadow-2xl max-h-[82vh] overflow-y-auto p-5">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Bằng chứng Video</h3>
              <button type="button" onClick={() => setEvidenceOpen(false)} aria-label="Đóng" className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600">✕</button>
            </div>
            <VideoEvidencePanel
              markers={evidenceMarkers}
              activeMarkerId={activeMarkerId}
              onSelectMarker={(m) => {
                setActiveMarkerId(m.id);
                setSeekRequest((prev) => ({ seconds: m.timestampSeconds, nonce: (prev?.nonce ?? 0) + 1 }));
                setEvidenceOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {/* TrustLens Sheet (Demo only) */}
      {DEMO_MODE && trustLensOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setTrustLensOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label="TrustLens" className="relative z-10 w-full md:max-w-lg bg-white text-slate-900 rounded-t-3xl md:rounded-3xl shadow-2xl max-h-[84vh] overflow-y-auto p-5">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">TrustLens</h3>
              <button type="button" onClick={() => setTrustLensOpen(false)} aria-label="Đóng" className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600">✕</button>
            </div>
            <TrustLensPanel
              claims={trustLensClaims}
              activeClaimId={activeClaimId}
              onSelectClaim={(c) => {
                setActiveClaimId(c.id);
                setSeekRequest((prev) => ({ seconds: c.timestampSeconds, nonce: (prev?.nonce ?? 0) + 1 }));
                setTrustLensOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
