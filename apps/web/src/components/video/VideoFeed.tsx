'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import type { VideoCard } from '@/lib/types';
import { MOCK_SHOPS } from '@/lib/mocks';
import VideoFeedItem from './VideoFeedItem';
import RecommendedProducts from './RecommendedProducts';

interface VideoFeedProps {
  videos: VideoCard[];
  initialVideoId?: string;
}

export default function VideoFeed({ videos, initialVideoId }: VideoFeedProps) {
  const initialIndex = initialVideoId
    ? Math.max(0, videos.findIndex((v) => v.id === initialVideoId))
    : 0;

  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [mobileRecOpen, setMobileRecOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  // Page Visibility API — pause when browser tab is hidden
  useEffect(() => {
    const onVisChange = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  // Scroll to initialVideoId on mount if provided
  useEffect(() => {
    if (initialIndex > 0) {
      const el = itemRefs.current.get(initialIndex);
      el?.scrollIntoView({ behavior: 'auto' });
    }
  }, [initialIndex]);

  // IntersectionObserver on scroll-snap container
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
      { root: container, threshold: 0.65 }
    );

    for (const el of itemRefs.current.values()) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [videos]);

  const scrollToIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(idx, videos.length - 1));
      const el = itemRefs.current.get(clamped);
      el?.scrollIntoView({ behavior: 'smooth' });
    },
    [videos.length]
  );

  // Keyboard navigation (ArrowUp / ArrowDown)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, scrollToIndex]);

  if (videos.length === 0) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <p className="text-base font-semibold">Chưa có video nào</p>
        <Link
          href="/"
          className="mt-4 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold transition"
        >
          Quay lại Cửa hàng
        </Link>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full bg-slate-950 text-white flex overflow-hidden">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col justify-between border-r border-white/10 bg-slate-950/95 p-5">
        <div>
          <Link href="/" className="flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center font-black text-white shadow">
              S
            </div>
            <div>
              <span className="font-bold text-base tracking-tight block leading-none">SmartShop AI</span>
              <span className="text-[10px] text-indigo-300 font-medium">Video Shopping</span>
            </div>
          </Link>

          <nav className="space-y-1.5" aria-label="Điều hướng Video">
            <Link
              href="/"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <span>🛍️</span>
              <span>Cửa hàng</span>
            </Link>
            <Link
              href="/video"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 text-white shadow-sm"
            >
              <span>🎬</span>
              <span>Video Feed</span>
            </Link>
            <Link
              href="/ai"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <span>✨</span>
              <span>Trợ lý AI</span>
            </Link>
            <Link
              href="/gio-hang"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <span>🛒</span>
              <span>Giỏ hàng</span>
            </Link>
            <Link
              href="/tai-khoan"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <span>👤</span>
              <span>Tài khoản</span>
            </Link>
          </nav>
        </div>

        <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-[11px] text-white/60 space-y-1">
          <p className="font-semibold text-white/80">Phím tắt</p>
          <p>↑ / ↓ : Chuyển video</p>
          <p>Space / K : Phát / Tạm dừng</p>
          <p>M : Tắt / Bật tiếng</p>
        </div>
      </aside>

      {/* Center Scroll-Snap Video Feed */}
      <div className="relative flex-1 h-full flex items-center justify-center">
        {/* Mobile Top Bar */}
        <div className="lg:hidden absolute top-3 left-3 right-3 z-30 flex items-center justify-between pointer-events-none">
          <Link
            href="/"
            className="pointer-events-auto px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-xs font-semibold text-white"
          >
            ← Shop
          </Link>
          <button
            onClick={() => setMobileRecOpen(true)}
            className="pointer-events-auto px-3 py-1.5 rounded-full bg-indigo-600/90 backdrop-blur-md border border-indigo-400/30 text-xs font-semibold text-white shadow"
          >
            ✨ Gợi ý AI
          </button>
        </div>

        {/* Scroll Snap Container */}
        <div
          ref={containerRef}
          className="h-full w-full overflow-y-scroll snap-y snap-mandatory scroll-smooth no-scrollbar"
          style={{ scrollbarWidth: 'none' }}
        >
          {videos.map((video, idx) => {
            const shop = MOCK_SHOPS.find((s) => s.id === video.shop_id);
            const isActive = idx === activeIndex && isTabVisible;
            // Preload active video and only the next video (avoid decoding many videos at once)
            const shouldLoad = idx === activeIndex || idx === activeIndex + 1;

            return (
              <div
                key={video.id}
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
                />
              </div>
            );
          })}
        </div>

        {/* Desktop Up/Down Navigation Buttons */}
        <div className="hidden md:flex flex-col gap-2 absolute right-4 top-1/2 -translate-y-1/2 z-30">
          <button
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Video trước"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center transition border border-white/10"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
            </svg>
          </button>
          <span className="text-[11px] text-center text-white/60 font-mono">
            {activeIndex + 1}/{videos.length}
          </span>
          <button
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex === videos.length - 1}
            aria-label="Video tiếp theo"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center transition border border-white/10"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Điều hướng di động"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-950/90 backdrop-blur-md border-t border-white/10 flex items-center justify-around py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <Link href="/" className="text-[11px] text-white/70 hover:text-white font-medium px-2 py-1">
            Shop
          </Link>
          <Link href="/video" className="text-[11px] text-indigo-400 font-bold px-2 py-1">
            Video
          </Link>
          <Link href="/ai" className="text-[11px] text-white/70 hover:text-white font-medium px-2 py-1">
            AI
          </Link>
          <Link href="/gio-hang" className="text-[11px] text-white/70 hover:text-white font-medium px-2 py-1">
            Giỏ hàng
          </Link>
          <Link href="/tai-khoan" className="text-[11px] text-white/70 hover:text-white font-medium px-2 py-1">
            Tài khoản
          </Link>
        </nav>
      </div>

      {/* Desktop Right AI Recommendation Panel */}
      <aside className="hidden xl:flex w-80 shrink-0 flex-col border-l border-white/10 bg-slate-950/95 p-4 overflow-y-auto gap-4">
        <RecommendedProducts limit={4} variant="panel" title="Gợi ý theo video" />
        <Link
          href="/ai"
          className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-center text-xs font-semibold text-white transition"
        >
          Mở Trợ lý Mua sắm AI →
        </Link>
      </aside>

      {/* Mobile AI Recommendation Bottom Sheet */}
      {mobileRecOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center xl:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileRecOpen(false)}
          />
          <div className="relative z-10 w-full bg-slate-900 rounded-t-3xl p-4 max-h-[80vh] overflow-y-auto border-t border-white/15">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-white">Gợi ý thông minh</span>
              <button
                onClick={() => setMobileRecOpen(false)}
                className="px-3 py-1 rounded-full bg-white/10 text-xs text-white"
              >
                Đóng
              </button>
            </div>
            <RecommendedProducts limit={4} variant="compact" title="Sản phẩm dành cho bạn" />
          </div>
        </div>
      )}
    </div>
  );
}
