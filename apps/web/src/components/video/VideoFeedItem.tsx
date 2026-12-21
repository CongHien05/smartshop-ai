'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import type { VideoCard, ProductCard, Shop } from '@/lib/types';
import { mockApi } from '@/lib/mocks';
import { getWebPulseClip, formatPulseClock } from '@/lib/pulse/pulse-media';
import { useWebPulse } from '@/components/providers/WebPulseProvider';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import VideoPlayer, { type VideoPlayerExternalCommand } from './VideoPlayer';
import VideoActionRail from './VideoActionRail';
import VideoProductOverlay from './VideoProductOverlay';
import ProductBottomSheet from './ProductBottomSheet';
import TrustLensPanel from './TrustLensPanel';
import { recordVideoSignal } from '@/lib/recommendation-demo-engine';
import { getEvidenceForVideo } from '@/lib/v3-fixtures';
import { getTrustLensClaimsForVideo, type TrustLensClaim } from '@/lib/trustlens-claims';

export type WebPulseFeedTab = 'for_you' | 'liked';

export interface ActiveVideoMetaSnapshot {
  videoId: string;
  products: ProductCard[];
  shopName: string;
  currentTimeSec: number;
  durationSec: number;
  sourceId: string;
  mediaVersion: string;
  hook: string;
}

interface VideoFeedItemProps {
  video: VideoCard;
  shop?: Shop;
  isActive: boolean;
  shouldLoad: boolean;
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  feedTab: WebPulseFeedTab;
  onChangeFeedTab: (tab: WebPulseFeedTab) => void;
  onOpenSearch: () => void;
  initialSeekRequest?: { seconds: number; nonce: number } | null;
  externalCommand?: VideoPlayerExternalCommand | null;
  actionSignal?: { type: 'like' | 'pin' | 'products' | 'trustlens'; nonce: number } | null;
  desktopWideInspector?: boolean;
  onDesktopInspect?: (mode: 'products' | 'trustlens') => void;
  onMetaChange?: (meta: ActiveVideoMetaSnapshot) => void;
}

interface HeartBurstState {
  id: number;
  x: number;
  y: number;
}

const SPARKLE_VECTORS = [
  { dx: '-46px', dy: '-38px', color: '#FF375E' },
  { dx: '48px', dy: '-34px', color: '#D1FF51' },
  { dx: '-56px', dy: '12px', color: '#FFFFFF' },
  { dx: '56px', dy: '16px', color: '#FF375E' },
  { dx: '-34px', dy: '46px', color: '#D1FF51' },
  { dx: '34px', dy: '46px', color: '#FFFFFF' },
  { dx: '0px', dy: '-58px', color: '#FF375E' },
  { dx: '0px', dy: '56px', color: '#D1FF51' },
];

export default function VideoFeedItem({
  video,
  shop,
  isActive,
  shouldLoad,
  muted,
  onMutedChange,
  feedTab,
  onChangeFeedTab,
  onOpenSearch,
  initialSeekRequest,
  externalCommand,
  actionSignal,
  desktopWideInspector = false,
  onDesktopInspect,
  onMetaChange,
}: VideoFeedItemProps) {
  const pulseClip = getWebPulseClip(video.id);
  const sourceId = pulseClip?.sourceId ?? `src-web-${video.id}`;
  const mediaVersion = pulseClip?.mediaVersion ?? 'v1-demo-cc0';
  const hookText = pulseClip?.hook ?? video.caption ?? 'Video mua sắm SmartShop AI';
  const trackText = pulseClip?.track ?? (shop?.name ? `Âm thanh · ${shop.name}` : 'SmartShop Pulse');
  const isVertical916 = Boolean(pulseClip);

  const [playbackUrl, setPlaybackUrl] = useState<string>(pulseClip?.videoUrl ?? '');
  const [expiresAt, setExpiresAt] = useState<number>(pulseClip ? Number.MAX_SAFE_INTEGER : 0);
  const [products, setProducts] = useState<ProductCard[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [trustLensOpen, setTrustLensOpen] = useState(false);
  const [seekRequest, setSeekRequest] = useState<{ seconds: number; nonce: number } | null>(
    initialSeekRequest ?? null
  );
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [urlError, setUrlError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [heartBursts, setHeartBursts] = useState<HeartBurstState[]>([]);

  const { effectiveReducedMotion } = useWebNoel();
  const {
    isVideoLiked,
    toggleLikeVideo,
    likeVideoForce,
    getPinsForVideo,
    pinVideoMoment,
  } = useWebPulse();

  const lastReportedSecRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  const durationRef = useRef<number>(video.duration_ms ? video.duration_ms / 1000 : 8);
  const handledActionNonceRef = useRef<number>(-1);
  const burstSeqRef = useRef<number>(0);

  const evidenceMarkers = getEvidenceForVideo(video.id);
  const trustLensClaims = getTrustLensClaimsForVideo(video.id);
  const liked = isVideoLiked(video.id);
  const videoPins = getPinsForVideo(video.id, sourceId, mediaVersion);
  const latestPinClock =
    videoPins.length > 0 ? formatPulseClock(videoPins[videoPins.length - 1].timestampSec) : null;

  // Apply external initial seek request (e.g. jump from Account Pinned Moments)
  useEffect(() => {
    if (!initialSeekRequest) return;
    const t = setTimeout(() => {
      setSeekRequest(initialSeekRequest);
    }, 0);
    return () => clearTimeout(t);
  }, [initialSeekRequest]);

  // Fetch playback URL if not local Pulse clip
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

  // Report active video metadata snapshot up to VideoFeed (for Desktop Right Inspector)
  useEffect(() => {
    if (!isActive || !onMetaChange) return;
    onMetaChange({
      videoId: video.id,
      products,
      shopName: shop?.name ?? 'SmartShop Seller',
      currentTimeSec: currentTimeRef.current,
      durationSec: durationRef.current,
      sourceId,
      mediaVersion,
      hook: hookText,
    });
  }, [isActive, video.id, products, shop?.name, sourceId, mediaVersion, hookText, onMetaChange]);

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

  const handleTimeUpdate = useCallback(
    (currentTime: number, duration: number) => {
      currentTimeRef.current = currentTime;
      if (duration > 0) durationRef.current = duration;
      if (Math.floor(currentTime) - Math.floor(lastReportedSecRef.current) >= 2) {
        lastReportedSecRef.current = currentTime;
        recordVideoSignal({
          videoId: video.id,
          type: 'watch_progress',
          watchSeconds: currentTime,
          durationSeconds: duration,
        });
      }
    },
    [video.id]
  );

  const handleEnded = useCallback(() => {
    recordVideoSignal({
      videoId: video.id,
      type: 'watch_complete',
    });
  }, [video.id]);

  const handlePinCurrentMoment = useCallback(() => {
    pinVideoMoment({
      videoId: video.id,
      sourceId,
      mediaVersion,
      productId: products[0]?.id ?? pulseClip?.productId ?? null,
      hook: hookText,
      timestampSec: currentTimeRef.current,
      durationSec: durationRef.current || 8,
    });
  }, [pinVideoMoment, video.id, sourceId, mediaVersion, products, pulseClip?.productId, hookText]);

  const handleDoubleTapLike = useCallback(
    (coords: { x: number; y: number }) => {
      likeVideoForce(video.id);
      if (effectiveReducedMotion) return;
      const id = ++burstSeqRef.current;
      setHeartBursts((prev) => [...prev.slice(-3), { id, x: coords.x, y: coords.y }]);
      setTimeout(() => {
        setHeartBursts((prev) => prev.filter((b) => b.id !== id));
      }, 700);
    },
    [likeVideoForce, video.id, effectiveReducedMotion]
  );

  const openProducts = () => {
    if (desktopWideInspector && onDesktopInspect) {
      onDesktopInspect('products');
    } else {
      setSheetOpen(true);
    }
  };

  const openTrustLens = () => {
    if (desktopWideInspector && onDesktopInspect) {
      onDesktopInspect('trustlens');
    } else {
      setTrustLensOpen(true);
    }
  };

  // Handle parent keyboard shortcut action signals (L / G / P)
  useEffect(() => {
    if (!isActive || !actionSignal) return;
    if (handledActionNonceRef.current === actionSignal.nonce) return;
    handledActionNonceRef.current = actionSignal.nonce;

    const sig = actionSignal.type;
    queueMicrotask(() => {
      if (sig === 'like') {
        toggleLikeVideo(video.id);
      } else if (sig === 'pin') {
        handlePinCurrentMoment();
      } else if (sig === 'products') {
        if (desktopWideInspector && onDesktopInspect) {
          onDesktopInspect('products');
        } else {
          setSheetOpen(true);
        }
      } else if (sig === 'trustlens') {
        if (desktopWideInspector && onDesktopInspect) {
          onDesktopInspect('trustlens');
        } else {
          setTrustLensOpen(true);
        }
      }
    });
  }, [
    isActive,
    actionSignal,
    toggleLikeVideo,
    video.id,
    handlePinCurrentMoment,
    desktopWideInspector,
    onDesktopInspect,
  ]);

  const handleProductClick = (product: ProductCard) => {
    recordVideoSignal({
      videoId: video.id,
      type: 'product_click',
      productId: product.id,
    });
  };

  const shopLabel = shop?.name ?? 'TechViet Store';
  const shopMonogram = shopLabel.trim().charAt(0).toUpperCase();

  return (
    <div className="relative h-full w-full flex items-center justify-center snap-start snap-always">
      {/* 9:16 Pulse Video Stage (Full-bleed on Mobile, Tall Borderless Cinema Stage on Desktop) */}
      <div className="relative w-full h-full lg:h-[min(calc(100dvh-2.25rem),860px)] lg:w-auto lg:aspect-[9/16] bg-[#08090D] lg:rounded-[28px] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] lg:ring-1 lg:ring-white/14">
        {urlError ? (
          <div className="h-full w-full flex flex-col items-center justify-center text-white p-6 text-center bg-[#08090D]">
            <p className="text-sm font-semibold">Không thể tải luồng phát video</p>
            <button
              type="button"
              onClick={() => {
                setUrlError(false);
                setPlaybackUrl('');
              }}
              className="mt-3 px-4 py-2 rounded-full bg-[#D1FF51] text-[#101409] text-xs font-extrabold transition"
            >
              Thử tải lại
            </button>
          </div>
        ) : playbackUrl ? (
          <VideoPlayer
            src={playbackUrl}
            poster={pulseClip?.posterUrl}
            posterAlt={pulseClip?.alt}
            isVertical916={isVertical916}
            isActive={isActive}
            isModalOpen={sheetOpen || trustLensOpen}
            muted={muted}
            onMutedChange={onMutedChange}
            seekRequest={seekRequest}
            externalCommand={externalCommand}
            markers={evidenceMarkers}
            pinnedTimestampsSec={videoPins.map((p) => p.timestampSec)}
            onDoubleTapLike={handleDoubleTapLike}
            onPlayingChange={setIsPlaying}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleEnded}
            pulseMode={true}
            enableInternalHotkeys={false}
            className="w-full h-full"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-[#08090D]">
            <div className="w-8 h-8 border-2 border-white/20 border-t-[#D1FF51] rounded-full animate-spin" />
          </div>
        )}

        {/* Double-tap Coral Heart Burst + 8 Sparkles */}
        <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden="true">
          {heartBursts.map((burst) => (
            <div
              key={burst.id}
              style={{ left: `${burst.x}px`, top: `${burst.y}px` }}
              className="absolute"
            >
              <div className="pulse-heart-burst drop-shadow-[0_6px_22px_rgba(255,55,94,0.55)]">
                <svg className="w-24 h-24 text-[#FF375E]" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                </svg>
              </div>
              {SPARKLE_VECTORS.map((sp, i) => (
                <span
                  key={i}
                  className="pulse-sparkle-dot absolute w-2 h-2 rounded-full"
                  style={
                    {
                      backgroundColor: sp.color,
                      '--dx': sp.dx,
                      '--dy': sp.dy,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          ))}
        </div>

        {/* Subtle Top & Bottom Cinematic Legibility Scrims */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#08090D]/72 via-[#08090D]/28 to-transparent z-10" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-[#08090D]/92 via-[#08090D]/45 to-transparent z-10" />

        {/* Clean Pulse Top Overlay Bar: Mute | Dành cho bạn / Đã thích | Search (ZERO overlap at 320px!) */}
        <div className="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2">
          {/* Mute / Unmute */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMutedChange(!muted);
            }}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            aria-pressed={!muted}
            className="w-10 h-10 rounded-full bg-[#08090D]/50 hover:bg-[#08090D]/75 border border-white/15 backdrop-blur-md text-white flex items-center justify-center shrink-0 transition"
          >
            {muted ? (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
              </svg>
            ) : (
              <svg className="w-4 h-4 text-[#D1FF51]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
              </svg>
            )}
          </button>

          {/* Center Tabs: Dành cho bạn | Đã thích with 28x3px Acid Lime indicator */}
          <div className="flex items-center gap-5" role="tablist" aria-label="Bộ lọc luồng video">
            <button
              type="button"
              role="tab"
              aria-selected={feedTab === 'for_you'}
              onClick={(e) => {
                e.stopPropagation();
                onChangeFeedTab('for_you');
              }}
              className="relative py-1.5 text-[13.5px] font-bold tracking-tight transition"
            >
              <span className={feedTab === 'for_you' ? 'text-white drop-shadow' : 'text-white/60 hover:text-white/85'}>
                Dành cho bạn
              </span>
              {feedTab === 'for_you' && (
                <span className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 w-7 h-[3px] rounded-full bg-[#D1FF51]" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={feedTab === 'liked'}
              onClick={(e) => {
                e.stopPropagation();
                onChangeFeedTab('liked');
              }}
              className="relative py-1.5 text-[13.5px] font-bold tracking-tight transition"
            >
              <span className={feedTab === 'liked' ? 'text-white drop-shadow' : 'text-white/60 hover:text-white/85'}>
                Đã thích
              </span>
              {feedTab === 'liked' && (
                <span className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 w-7 h-[3px] rounded-full bg-[#D1FF51]" />
              )}
            </button>
          </div>

          {/* Search */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenSearch();
            }}
            aria-label="Tìm video hoặc sản phẩm"
            className="w-10 h-10 rounded-full bg-[#08090D]/50 hover:bg-[#08090D]/75 border border-white/15 backdrop-blur-md text-white flex items-center justify-center shrink-0 transition"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
            </svg>
          </button>
        </div>

        {/* Bottom Overlay Stack: Positioned cleanly above the Pulse Scrubber (and Mobile 5-Tab Bar) */}
        <div className="absolute inset-x-3 bottom-[92px] lg:bottom-10 z-20 pointer-events-none flex flex-col gap-3">
          {/* Row: Bottom-Left Hook/Shop/Equalizer + Bottom-Right Max-3 Action Rail */}
          <div className="flex items-end justify-between gap-3">
            {/* Creator & Hook Block */}
            <div className="min-w-0 flex-1 pointer-events-auto space-y-2 pb-0.5">
              {/* Shop Monogram + Honest DEMO badge */}
              <div className="flex items-center gap-2 flex-wrap">
                <Link
                  href={`/cua-hang/${video.shop_id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-2 group"
                >
                  <span className="w-7 h-7 rounded-full bg-[#17181F] border border-white/25 flex items-center justify-center text-[11px] font-extrabold text-[#D1FF51]">
                    {shopMonogram}
                  </span>
                  <span className="text-[13px] font-bold text-white drop-shadow group-hover:text-[#D1FF51] transition-colors">
                    {shopLabel}
                  </span>
                </Link>
                <span className="px-2 py-0.5 rounded-full bg-white/14 backdrop-blur-sm border border-white/15 text-[10px] font-bold uppercase tracking-wider text-white/90">
                  DEMO
                </span>
              </div>

              {/* Bold Editorial Hook */}
              <p className="text-[17px] font-extrabold text-white leading-snug tracking-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)] line-clamp-2">
                {hookText}
              </p>

              {/* Animated 5-Bar Lime Equalizer + Track */}
              <div className="flex items-center gap-2">
                <div
                  aria-hidden="true"
                  className={`flex items-end gap-[2.5px] h-3 ${
                    !isPlaying || !isActive || effectiveReducedMotion ? 'pulse-eq-paused' : ''
                  }`}
                >
                  {[0, 0.16, 0.32, 0.1, 0.24].map((delay, i) => (
                    <span
                      key={i}
                      className="pulse-eq-bar w-[2.5px] h-full rounded-full bg-[#D1FF51]"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </div>
                <span className="text-[11.5px] font-medium text-white/80 truncate drop-shadow">
                  {trackText}
                </span>
              </div>
            </div>

            {/* Right Action Rail (Thích · Ghim · TrustLens) */}
            <div className="pointer-events-auto shrink-0">
              <VideoActionRail
                liked={liked}
                onToggleLike={() => toggleLikeVideo(video.id)}
                latestPinClock={latestPinClock}
                pinCount={videoPins.length}
                onPinMoment={handlePinCurrentMoment}
                trustBadgeCount={trustLensClaims.length}
                onOpenTrustLens={openTrustLens}
              />
            </div>
          </div>

          {/* Single Dark-Glass Product Bar ("Xem ›") */}
          {products.length > 0 && (
            <div className="pointer-events-auto">
              <VideoProductOverlay
                products={products}
                shortTitle={pulseClip?.shortTitle}
                onOpenSheet={openProducts}
                onProductClick={handleProductClick}
              />
            </div>
          )}
        </div>
      </div>

      {/* Product Bottom Sheet Modal (Mobile + narrow desktop) */}
      <ProductBottomSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        videoId={video.id}
        products={products}
        shopName={shopLabel}
        onProductClick={handleProductClick}
        onOpenTrustLens={openTrustLens}
      />

      {/* TrustLens Sheet Modal */}
      {trustLensOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setTrustLensOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="TrustLens kiểm chứng nguồn thông tin"
            className="relative z-10 w-full md:max-w-lg bg-[#17181F] border border-white/15 rounded-t-[28px] md:rounded-[28px] p-5 max-h-[82vh] overflow-y-auto text-white shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#D1FF51]">
                  TrustLens · Minh bạch nguồn dữ liệu
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">{hookText}</h3>
              </div>
              <button
                type="button"
                onClick={() => setTrustLensOpen(false)}
                className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                Đóng
              </button>
            </div>

            {pulseClip && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-500/12 p-3.5 space-y-1.5">
                <p className="text-xs font-bold text-amber-200">{pulseClip.demoBadgeLabel}</p>
                <p className="text-xs text-white/85 leading-relaxed">{pulseClip.trustDisclaimer}</p>
              </div>
            )}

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
