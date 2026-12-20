'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import type { VideoCard } from '@/lib/types';
import { MOCK_SHOPS } from '@/lib/mocks';
import VideoFeedItem from './VideoFeedItem';
import RecommendedProducts from './RecommendedProducts';
import { shouldIgnoreVideoHotkeyTarget } from '@/lib/commerce-store';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';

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
  const { totalCartQty } = useWebCommerce();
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

  // Keyboard navigation (ArrowUp / ArrowDown) — blocked while dialogs/interactive controls have focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const dialogPresent = Boolean(mobileRecOpen || document.querySelector('[role="dialog"]'));
      if (shouldIgnoreVideoHotkeyTarget(e.target as HTMLElement | null, dialogPresent)) return;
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
  }, [activeIndex, mobileRecOpen, scrollToIndex]);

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
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span>Cửa hàng</span>
            </Link>
            <Link
              href="/video"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Video Feed</span>
            </Link>
            <Link
              href="/ai"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.344.346a3.001 3.001 0 00-.868 2.122V18a2 2 0 11-4 0v-.232a3.001 3.001 0 00-.868-2.122l-.344-.346z" />
              </svg>
              <span>Trợ lý AI</span>
            </Link>
            <Link
              href="/so-sanh"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <span>So sánh</span>
            </Link>
            <Link
              href="/intent-pilot"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <span>IntentPilot</span>
            </Link>
            <Link
              href="/ngan-sach"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Ngân sách</span>
            </Link>
            <Link
              href="/ai-lab"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
              </svg>
              <span>AI Lab</span>
            </Link>
            <Link
              href="/gio-hang"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <span>Giỏ hàng</span>
              {totalCartQty > 0 && (
                <span className="ml-auto rounded-full bg-indigo-500 px-2 py-0.5 text-[10px] font-bold text-white">
                  {totalCartQty}
                </span>
              )}
            </Link>
            <Link
              href="/tai-khoan"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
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
            Giỏ hàng{totalCartQty > 0 ? ` (${totalCartQty})` : ''}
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
