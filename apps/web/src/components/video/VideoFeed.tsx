'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import type { VideoCard } from '@/lib/types';
import { MOCK_PRODUCTS, MOCK_SHOPS } from '@/lib/mocks';
import {
  formatPulseClock,
  getWebPulseClip,
} from '@/lib/pulse/pulse-media';
import { normalizeVietnameseText } from '@/lib/search-filter';
import { shouldIgnoreVideoHotkeyTarget } from '@/lib/commerce-store';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import { useWebPulse } from '@/components/providers/WebPulseProvider';
import VideoFeedItem, {
  type ActiveVideoMetaSnapshot,
  type WebPulseFeedTab,
} from './VideoFeedItem';
import type { VideoPlayerExternalCommand } from './VideoPlayer';
import ProductBottomSheet from './ProductBottomSheet';
import TrustLensPanel from './TrustLensPanel';
import { getTrustLensClaimsForVideo } from '@/lib/trustlens-claims';

interface VideoFeedProps {
  videos: VideoCard[];
  initialVideoId?: string;
  initialSeekSec?: number;
  initialReq?: string;
  initialTab?: WebPulseFeedTab;
}

type DesktopRightPanelTab = 'discover' | 'products' | 'trustlens';

export default function VideoFeed({
  videos,
  initialVideoId,
  initialSeekSec,
  initialReq,
  initialTab = 'for_you',
}: VideoFeedProps) {
  const { totalCartQty } = useWebCommerce();
  const {
    likedVideoIds,
    pinnedMoments,
    removePinnedMoment,
    undoRemovePinnedMoment,
    lastRemovedPin,
  } = useWebPulse();

  const [feedTab, setFeedTab] = useState<WebPulseFeedTab>(initialTab);
  const [muted, setMuted] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [rightTab, setRightTab] = useState<DesktopRightPanelTab>('discover');
  const [isXlDesktop, setIsXlDesktop] = useState(false);

  const [externalCommand, setExternalCommand] = useState<VideoPlayerExternalCommand | null>(null);
  const [actionSignal, setActionSignal] = useState<{
    type: 'like' | 'pin' | 'products' | 'trustlens';
    nonce: number;
  } | null>(null);
  const [seekByVideo, setSeekByVideo] = useState<Record<string, { seconds: number; nonce: number }>>(
    () =>
      initialVideoId && initialSeekSec !== undefined
        ? { [initialVideoId]: { seconds: initialSeekSec, nonce: 1 } }
        : {}
  );
  const [activeMeta, setActiveMeta] = useState<ActiveVideoMetaSnapshot | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const wheelLockUntilRef = useRef<number>(0);
  const cmdNonceRef = useRef<number>(10);
  const appliedReqRef = useRef<string | undefined>(initialReq);

  const visibleVideos = useMemo(() => {
    if (feedTab === 'liked') {
      const likedSet = new Set(likedVideoIds);
      return videos.filter((v) => likedSet.has(v.id));
    }
    return videos;
  }, [feedTab, likedVideoIds, videos]);

  const initialIndex = useMemo(() => {
    if (!initialVideoId) return 0;
    const idx = visibleVideos.findIndex((v) => v.id === initialVideoId);
    return idx >= 0 ? idx : 0;
  }, [initialVideoId, visibleVideos]);

  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const safeActiveIndex =
    visibleVideos.length === 0 ? 0 : Math.min(activeIndex, visibleVideos.length - 1);
  const activeVideo = visibleVideos[safeActiveIndex] ?? null;
  const activePulseClip = activeVideo ? getWebPulseClip(activeVideo.id) : null;

  // Detect >= 1280px desktop for inline Right Inspector without hydration mismatch
  useEffect(() => {
    const check = () => setIsXlDesktop(window.innerWidth >= 1280);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Page Visibility API — pause when browser tab is hidden
  useEffect(() => {
    const onVisChange = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  // Apply deep link (?v=...&t=...&req=...) when route params change
  useEffect(() => {
    if (!initialVideoId) return;
    const idx = visibleVideos.findIndex((v) => v.id === initialVideoId);
    if (idx < 0) return;

    const timer = setTimeout(() => {
      setActiveIndex(idx);
      const el = itemRefs.current.get(idx);
      el?.scrollIntoView({ behavior: 'auto' });
      if (initialSeekSec !== undefined && appliedReqRef.current !== initialReq) {
        appliedReqRef.current = initialReq;
        cmdNonceRef.current += 1;
        setSeekByVideo((prev) => ({
          ...prev,
          [initialVideoId]: { seconds: initialSeekSec, nonce: cmdNonceRef.current },
        }));
      }
    }, 20);
    return () => clearTimeout(timer);
  }, [initialVideoId, initialSeekSec, initialReq, visibleVideos]);

  // IntersectionObserver on vertical scroll-snap container
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            for (const [idx, el] of itemRefs.current.entries()) {
              if (el === entry.target) {
                setActiveIndex(idx);
                break;
              }
            }
          }
        }
      },
      { root: container, threshold: 0.6 }
    );

    for (const el of itemRefs.current.values()) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [visibleVideos]);

  const scrollToIndex = useCallback(
    (idx: number, instant = false) => {
      if (visibleVideos.length === 0) return;
      const clamped = Math.max(0, Math.min(idx, visibleVideos.length - 1));
      setActiveIndex(clamped);
      const el = itemRefs.current.get(clamped);
      el?.scrollIntoView({ behavior: instant ? 'auto' : 'smooth' });
    },
    [visibleVideos.length]
  );

  // Inertial wheel cooldown so 1 trackpad/mouse gesture moves exactly 1 video
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (Math.abs(e.deltaY) < 18) return;
      e.preventDefault();
      const now = Date.now();
      if (now < wheelLockUntilRef.current) return;
      wheelLockUntilRef.current = now + 460;
      scrollToIndex(safeActiveIndex + (e.deltaY > 0 ? 1 : -1));
    },
    [safeActiveIndex, scrollToIndex]
  );

  const jumpToVideoAndTime = useCallback(
    (videoId: string, seconds?: number) => {
      const doJump = (list: VideoCard[]) => {
        const idx = list.findIndex((v) => v.id === videoId);
        if (idx >= 0) {
          scrollToIndex(idx, true);
          if (typeof seconds === 'number') {
            cmdNonceRef.current += 1;
            setSeekByVideo((prev) => ({
              ...prev,
              [videoId]: { seconds, nonce: cmdNonceRef.current },
            }));
          }
        }
      };

      if (feedTab === 'liked' && !visibleVideos.some((v) => v.id === videoId)) {
        setFeedTab('for_you');
        setTimeout(() => doJump(videos), 40);
      } else {
        doJump(visibleVideos);
      }
    },
    [feedTab, scrollToIndex, videos, visibleVideos]
  );

  // Single-source centralized keyboard shortcuts (guarded against focused controls & dialogs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && searchOpen) {
        e.preventDefault();
        setSearchOpen(false);
        return;
      }
      const dialogPresent = Boolean(searchOpen || document.querySelector('[role="dialog"]'));
      if (shouldIgnoreVideoHotkeyTarget(e.target as HTMLElement | null, dialogPresent)) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          scrollToIndex(safeActiveIndex + 1);
          break;
        case 'ArrowUp':
          e.preventDefault();
          scrollToIndex(safeActiveIndex - 1);
          break;
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          cmdNonceRef.current += 1;
          setExternalCommand({ type: 'toggle-play', nonce: cmdNonceRef.current });
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          setMuted((m) => !m);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          cmdNonceRef.current += 1;
          setExternalCommand({ type: 'seek-delta', value: -5, nonce: cmdNonceRef.current });
          break;
        case 'ArrowRight':
          e.preventDefault();
          cmdNonceRef.current += 1;
          setExternalCommand({ type: 'seek-delta', value: 5, nonce: cmdNonceRef.current });
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          cmdNonceRef.current += 1;
          setActionSignal({ type: 'like', nonce: cmdNonceRef.current });
          break;
        case 'g':
        case 'G':
          e.preventDefault();
          cmdNonceRef.current += 1;
          setActionSignal({ type: 'pin', nonce: cmdNonceRef.current });
          break;
        case 'p':
        case 'P':
          e.preventDefault();
          cmdNonceRef.current += 1;
          setActionSignal({ type: 'products', nonce: cmdNonceRef.current });
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [safeActiveIndex, searchOpen, scrollToIndex]);

  // Vietnamese diacritic-insensitive multi-token in-feed search
  const searchResults = useMemo(() => {
    const q = normalizeVietnameseText(searchQuery);
    const tokens = q ? q.split(' ').filter(Boolean) : [];
    if (tokens.length === 0) return videos;
    return videos.filter((v) => {
      const clip = getWebPulseClip(v.id);
      const shop = MOCK_SHOPS.find((s) => s.id === v.shop_id);
      const prod = clip ? MOCK_PRODUCTS.find((p) => p.id === clip.productId) : null;
      const haystack = normalizeVietnameseText(
        [v.caption, clip?.hook, clip?.shortTitle, clip?.track, shop?.name, prod?.name]
          .filter(Boolean)
          .join(' ')
      );
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [searchQuery, videos]);

  // Up next (next 2 videos for Desktop Right Rail)
  const upNextVideos = useMemo(() => {
    if (visibleVideos.length <= 1) return [];
    const out: { video: VideoCard; index: number }[] = [];
    for (let offset = 1; offset <= 2; offset += 1) {
      const idx = safeActiveIndex + offset;
      if (idx < visibleVideos.length) {
        out.push({ video: visibleVideos[idx], index: idx });
      }
    }
    return out;
  }, [visibleVideos, safeActiveIndex]);

  const ambientTint = activePulseClip?.tint ?? '#1E1B4B';
  const activeClaims = activeVideo ? getTrustLensClaimsForVideo(activeVideo.id) : [];

  return (
    <div
      className="relative h-[100dvh] w-full bg-[#08090D] text-white flex overflow-hidden"
      style={{
        backgroundImage: `radial-gradient(ellipse 52% 65% at 50% 42%, ${ambientTint}66 0%, #08090D 72%)`,
      }}
    >
      {/* DESKTOP LEFT NAVIGATION RAIL (>= 1024px) */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col justify-between border-r border-white/10 bg-[#08090D]/80 backdrop-blur-md p-5 z-20">
        <div>
          <Link href="/" className="flex items-center gap-2.5 mb-7 group">
            <div className="w-9 h-9 rounded-xl bg-[#D1FF51] flex items-center justify-center font-black text-[#101409] shadow-sm">
              S
            </div>
            <div>
              <span className="font-bold text-[15px] tracking-tight block leading-none text-white group-hover:text-[#D1FF51] transition-colors">
                SmartShop AI
              </span>
              <span className="text-[10.5px] text-[#BCBCC5] font-medium">Pulse Video · Demo</span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full mb-5 flex items-center gap-2.5 px-3.5 py-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs text-[#BCBCC5] transition"
          >
            <svg className="w-4 h-4 shrink-0 text-white/75" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
            </svg>
            <span className="truncate">Tìm video, tai nghe, loa...</span>
          </button>

          <nav className="space-y-1" aria-label="Điều hướng Pulse">
            <button
              type="button"
              onClick={() => setFeedTab('for_you')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                feedTab === 'for_you'
                  ? 'bg-[#D1FF51] text-[#101409]'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Khám phá</span>
            </button>

            <button
              type="button"
              onClick={() => setFeedTab('liked')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                feedTab === 'liked'
                  ? 'bg-[#FF375E] text-white'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <svg className="w-4 h-4 shrink-0" fill={feedTab === 'liked' ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              <span>Đã thích</span>
              {likedVideoIds.length > 0 && (
                <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">
                  {likedVideoIds.length}
                </span>
              )}
            </button>

            <div className="my-2 border-t border-white/10" />

            <Link
              href="/"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span>Trang chủ</span>
            </Link>
            <Link
              href="/ai"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
              </svg>
              <span>Trợ lý AI</span>
            </Link>
            <Link
              href="/qua-tang"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
              </svg>
              <span>Quà tặng Noel</span>
            </Link>
            <Link
              href="/gio-hang"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <span>Giỏ hàng</span>
              {totalCartQty > 0 && (
                <span className="ml-auto rounded-full bg-[#D1FF51] px-2 py-0.5 text-[10px] font-extrabold text-[#101409]">
                  {totalCartQty}
                </span>
              )}
            </Link>
            <Link
              href="/tai-khoan"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span>Cá nhân</span>
              {pinnedMoments.length > 0 && (
                <span className="ml-auto rounded-full bg-white/12 px-2 py-0.5 text-[10px] font-semibold text-[#D1FF51]">
                  {pinnedMoments.length} mốc
                </span>
              )}
            </Link>
          </nav>
        </div>

        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 text-[11px] text-[#BCBCC5] space-y-1">
          <p className="font-bold text-white/90 mb-1">Phím tắt nhanh</p>
          <p>↑ / ↓ : Video trước / tiếp</p>
          <p>Space · M : Phát · Âm thanh</p>
          <p>L · G · P : Thích · Ghim · SP</p>
        </div>
      </aside>

      {/* CENTER VERTICAL VIDEO STAGE */}
      <div className="relative flex-1 h-full flex items-center justify-center min-w-0">
        {visibleVideos.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-6 max-w-sm">
            <div className="w-16 h-16 rounded-full bg-white/8 border border-white/12 flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-[#FF375E]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
            </div>
            <h2 className="text-base font-bold text-white">
              {feedTab === 'liked' ? 'Chưa có video đã thích' : 'Chưa có video nào'}
            </h2>
            <p className="text-xs text-[#BCBCC5] mt-1.5 leading-relaxed">
              {feedTab === 'liked'
                ? 'Chạm đúp vào màn hình hoặc nhấn nút Thích để lưu video bạn quan tâm.'
                : 'Danh sách video đang được cập nhật.'}
            </p>
            <button
              type="button"
              onClick={() => setFeedTab('for_you')}
              className="mt-5 px-5 py-2.5 rounded-full bg-[#D1FF51] text-[#101409] text-xs font-extrabold transition hover:brightness-95"
            >
              Về Dành cho bạn
            </button>
          </div>
        ) : (
          <div
            ref={containerRef}
            onWheel={handleWheel}
            className="h-full w-full overflow-y-scroll snap-y snap-mandatory scroll-smooth no-scrollbar"
          >
            {visibleVideos.map((video, idx) => {
              const shop = MOCK_SHOPS.find((s) => s.id === video.shop_id);
              const isActive = idx === safeActiveIndex && isTabVisible;
              // Bounded preload: active + <=1 next clip only
              const shouldLoad = idx === safeActiveIndex || idx === safeActiveIndex + 1;

              return (
                <div
                  key={`${feedTab}-${video.id}`}
                  ref={(el) => {
                    if (el) itemRefs.current.set(idx, el);
                    else itemRefs.current.delete(idx);
                  }}
                  className="h-[100dvh] w-full snap-start snap-always flex items-center justify-center"
                >
                  <VideoFeedItem
                    video={video}
                    shop={shop}
                    isActive={isActive}
                    shouldLoad={shouldLoad}
                    muted={muted}
                    onMutedChange={setMuted}
                    feedTab={feedTab}
                    onChangeFeedTab={(t) => {
                      setFeedTab(t);
                      setActiveIndex(0);
                    }}
                    onOpenSearch={() => setSearchOpen(true)}
                    initialSeekRequest={seekByVideo[video.id] ?? null}
                    externalCommand={isActive ? externalCommand : null}
                    actionSignal={isActive ? actionSignal : null}
                    desktopWideInspector={isXlDesktop}
                    onDesktopInspect={(mode) => setRightTab(mode)}
                    onMetaChange={isActive ? setActiveMeta : undefined}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Desktop Floating Up/Down Stepper Controls */}
        {visibleVideos.length > 1 && (
          <div className="hidden lg:flex flex-col items-center gap-2 absolute right-4 top-1/2 -translate-y-1/2 z-20">
            <button
              type="button"
              onClick={() => scrollToIndex(safeActiveIndex - 1)}
              disabled={safeActiveIndex === 0}
              aria-label="Video trước"
              className="w-10 h-10 rounded-full bg-[#17181F]/80 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center transition border border-white/15 backdrop-blur-md"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
              </svg>
            </button>
            <span className="text-[11px] font-mono tabular-nums text-white/75 bg-[#08090D]/60 px-2 py-0.5 rounded-full border border-white/10">
              {safeActiveIndex + 1}/{visibleVideos.length}
            </span>
            <button
              type="button"
              onClick={() => scrollToIndex(safeActiveIndex + 1)}
              disabled={safeActiveIndex >= visibleVideos.length - 1}
              aria-label="Video tiếp theo"
              className="w-10 h-10 rounded-full bg-[#17181F]/80 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center transition border border-white/15 backdrop-blur-md"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
          </div>
        )}

        {/* MOBILE 5-TAB DARK PULSE BAR (< 1024px) */}
        <nav
          aria-label="Điều hướng di động"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#08090D]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
        >
          <Link href="/" className="flex flex-col items-center gap-0.5 py-1 text-white/65 hover:text-white">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            <span className="text-[10px] font-medium">Trang chủ</span>
          </Link>
          <Link href="/video" className="flex flex-col items-center gap-0.5 py-1 text-[#D1FF51]">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z" />
            </svg>
            <span className="text-[10px] font-bold">Khám phá</span>
          </Link>
          <Link href="/ai" className="flex flex-col items-center gap-0.5 py-1 text-white/65 hover:text-white">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
            </svg>
            <span className="text-[10px] font-medium">AI</span>
          </Link>
          <Link href="/gio-hang" className="relative flex flex-col items-center gap-0.5 py-1 text-white/65 hover:text-white">
            <div className="relative">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              {totalCartQty > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D1FF51] text-[#101409] text-[9px] font-extrabold flex items-center justify-center">
                  {totalCartQty}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium">Giỏ hàng</span>
          </Link>
          <Link href="/tai-khoan" className="flex flex-col items-center gap-0.5 py-1 text-white/65 hover:text-white">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <span className="text-[10px] font-medium">Cá nhân</span>
          </Link>
        </nav>
      </div>

      {/* DESKTOP RIGHT PANEL (>= 1280px): Khám phá (Tiếp theo + Mốc đã ghim) | Trong video | TrustLens */}
      <aside className="hidden xl:flex w-[368px] shrink-0 flex-col border-l border-white/10 bg-[#08090D]/80 backdrop-blur-md p-4 gap-3.5 overflow-hidden z-20">
        {/* Segmented Panel Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white/[0.06] border border-white/10">
          {(
            [
              { id: 'discover', label: 'Tiếp theo' },
              { id: 'products', label: 'Trong video' },
              { id: 'trustlens', label: 'TrustLens' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRightTab(tab.id)}
              className={`py-2 rounded-full text-xs font-bold transition ${
                rightTab === tab.id
                  ? 'bg-[#D1FF51] text-[#101409]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: UP NEXT + PINNED MOMENTS */}
        {rightTab === 'discover' && (
          <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
            {/* Up Next 2 Vertical Cards */}
            <section>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-white/80">
                  Tiếp theo
                </h2>
                <span className="text-[11px] text-[#BCBCC5]">
                  {visibleVideos.length} video
                </span>
              </div>
              {upNextVideos.length === 0 ? (
                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 text-xs text-[#BCBCC5] text-center">
                  Bạn đang ở cuối danh sách hiện tại.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {upNextVideos.map(({ video: nextVid, index: nextIdx }) => {
                    const clip = getWebPulseClip(nextVid.id);
                    return (
                      <button
                        key={nextVid.id}
                        type="button"
                        onClick={() => scrollToIndex(nextIdx)}
                        className="group relative aspect-[9/14] rounded-2xl overflow-hidden bg-[#17181F] border border-white/12 text-left hover:border-[#D1FF51]/60 transition"
                      >
                        {clip ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={clip.posterUrl}
                            alt={clip.alt}
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="absolute inset-0 bg-gradient-to-br from-indigo-950 via-slate-900 to-[#08090D]" />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                        <div className="absolute bottom-2.5 inset-x-2.5">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-black/60 text-[9px] font-bold text-[#D1FF51] mb-1">
                            {clip ? '3D · 00:08' : formatPulseClock((nextVid.duration_ms ?? 30000) / 1000)}
                          </span>
                          <p className="text-[11.5px] font-bold text-white line-clamp-2 leading-snug">
                            {clip?.hook ?? nextVid.caption}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Pinned Moments Section */}
            <section className="rounded-2xl bg-[#17181F]/80 border border-white/12 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-white">
                  Mốc đã ghim ({pinnedMoments.length})
                </h2>
                {lastRemovedPin && (
                  <button
                    type="button"
                    onClick={undoRemovePinnedMoment}
                    className="text-[11px] font-bold text-[#D1FF51] hover:underline"
                  >
                    Hoàn tác
                  </button>
                )}
              </div>

              {pinnedMoments.length === 0 ? (
                <p className="text-xs text-[#BCBCC5] leading-relaxed">
                  Nhấn <strong>Ghim</strong> (hoặc phím <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white font-mono text-[10px]">G</kbd>) để lưu khoảnh khắc sản phẩm cần xem lại.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                  {pinnedMoments.map((pin) => (
                    <div
                      key={pin.id}
                      className="flex items-center gap-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 p-2 transition"
                    >
                      <button
                        type="button"
                        onClick={() => jumpToVideoAndTime(pin.videoId, pin.timestampSec)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        <span className="shrink-0 px-2 py-1 rounded-lg bg-[#D1FF51] text-[#101409] font-mono text-[11px] font-extrabold tabular-nums">
                          {formatPulseClock(pin.timestampSec)}
                        </span>
                        <span className="text-xs text-white/90 truncate font-medium">
                          {pin.hook || pin.videoId}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removePinnedMoment(pin.id)}
                        aria-label={`Bỏ ghim mốc ${formatPulseClock(pin.timestampSec)}`}
                        className="w-7 h-7 rounded-full hover:bg-white/12 text-white/55 hover:text-rose-300 flex items-center justify-center shrink-0 transition"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Quick Contextual AI Shortcut */}
            {activeMeta && activeMeta.products[0] && (
              <Link
                href={`/ai?contextProductId=${encodeURIComponent(activeMeta.products[0].id)}&fromVideoId=${encodeURIComponent(activeMeta.videoId)}`}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/12 p-3.5 transition group"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#D1FF51]">✦ Hỏi AI về sản phẩm này</p>
                  <p className="text-xs text-white/80 truncate mt-0.5">
                    {activeMeta.products[0].name}
                  </p>
                </div>
                <span className="text-white/60 group-hover:text-[#D1FF51] transition">→</span>
              </Link>
            )}
          </div>
        )}

        {/* TAB 2: INLINE DARK-GLASS PRODUCT SHEET */}
        {rightTab === 'products' && activeMeta && (
          <ProductBottomSheet
            isOpen={true}
            inline={true}
            onClose={() => setRightTab('discover')}
            videoId={activeMeta.videoId}
            products={activeMeta.products}
            shopName={activeMeta.shopName}
            onOpenTrustLens={() => setRightTab('trustlens')}
          />
        )}

        {/* TAB 3: INLINE TRUSTLENS PANEL */}
        {rightTab === 'trustlens' && activeVideo && (
          <div className="flex-1 overflow-y-auto rounded-2xl bg-[#17181F]/80 border border-white/12 p-4 space-y-3.5">
            {activePulseClip && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/12 p-3 space-y-1">
                <p className="text-xs font-bold text-amber-200">{activePulseClip.demoBadgeLabel}</p>
                <p className="text-[11.5px] text-white/85 leading-relaxed">
                  {activePulseClip.trustDisclaimer}
                </p>
              </div>
            )}
            <TrustLensPanel
              claims={activeClaims}
              dark={true}
              onSelectClaim={(c) => {
                jumpToVideoAndTime(activeVideo.id, c.timestampSeconds);
              }}
            />
          </div>
        )}
      </aside>

      {/* VIETNAMESE IN-FEED SEARCH DIALOG */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-4 pt-12 md:pt-4">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setSearchOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tìm kiếm trong Video Shopping"
            className="relative z-10 w-full max-w-md bg-[#17181F] border border-white/15 rounded-[24px] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#08090D] border border-white/15 focus-within:border-[#D1FF51]">
                <svg className="w-4 h-4 text-white/60 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
                </svg>
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm tai nghe, dong ho, loa mini..."
                  className="w-full bg-transparent text-sm text-white placeholder:text-white/45 outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
              >
                Đóng
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {searchResults.length === 0 ? (
                <p className="text-xs text-[#BCBCC5] text-center py-6">
                  Không tìm thấy video khớp &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                searchResults.map((vid) => {
                  const clip = getWebPulseClip(vid.id);
                  const shop = MOCK_SHOPS.find((s) => s.id === vid.shop_id);
                  return (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        jumpToVideoAndTime(vid.id);
                      }}
                      className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-left transition"
                    >
                      <div className="w-11 h-14 rounded-xl overflow-hidden bg-[#08090D] shrink-0">
                        {clip ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={clip.posterUrl} alt={clip.alt} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#D1FF51] text-xs font-bold">
                            ▶
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white line-clamp-1">
                          {clip?.hook ?? vid.caption}
                        </p>
                        <p className="text-[11px] text-[#BCBCC5] mt-0.5 truncate">
                          {clip?.shortTitle ?? shop?.name ?? 'SmartShop Seller'}
                        </p>
                      </div>
                      <span className="text-[11px] font-bold text-[#D1FF51] shrink-0">Xem →</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
