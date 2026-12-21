'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import type { VideoCard } from '@/lib/types';
import { useShopDirectory } from '@/lib/api/shop-directory';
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

  const shopIds = useMemo(() => videos.map((v) => v.shop_id), [videos]);
  const shopDirectory = useShopDirectory(shopIds);

  useEffect(() => {
    const onVisChange = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    const onBlur = () => setIsTabVisible(false);
    const onFocus = () => setIsTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    if (initialIndex > 0) {
      const el = itemRefs.current.get(initialIndex);
      el?.scrollIntoView({ behavior: 'auto' });
    }
  }, [initialIndex]);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (document.querySelector('[role="dialog"]')) return;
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
    <div className="h-[100dvh] w-full bg-[#08090D] text-white flex overflow-hidden">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col justify-between border-r border-white/10 bg-[#08090D] p-5">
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
            <Link href="/" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition">
              <span>Cửa hàng</span>
            </Link>
            <Link href="/video" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
              <span>Video Feed</span>
            </Link>
            <Link href="/ai" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition">
              <span>Trợ lý AI</span>
            </Link>
            <Link href="/so-sanh" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition">
              <span>So sánh</span>
            </Link>
            <Link href="/ngan-sach" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition">
              <span>Ngân sách</span>
            </Link>
            <Link href="/ai-lab" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition">
              <span>AI Lab</span>
            </Link>
            <Link href="/gio-hang" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition">
              <span>Giỏ hàng</span>
            </Link>
            <Link href="/tai-khoan" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/10 transition">
              <span>Tài khoản</span>
            </Link>
          </nav>
        </div>

        <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-[11px] text-white/65 space-y-1">
          <p className="font-semibold text-white/85">Phím tắt</p>
          <p>↑ / ↓ : Chuyển video</p>
          <p>Space / K : Phát / Tạm dừng</p>
          <p>M : Tắt / Bật tiếng</p>
          <p>Chạm đúp : Thả tim</p>
        </div>
      </aside>

      {/* Center Scroll-Snap Video Feed */}
      <div className="relative flex-1 h-full flex items-center justify-center min-w-0">
        {/* Mobile Top Bar — clearly above item secondary controls */}
        <div className="lg:hidden absolute top-3 left-3 right-3 z-30 flex items-center justify-between pointer-events-none">
          <Link
            href="/"
            className="pointer-events-auto inline-flex min-h-9 items-center px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/20 text-xs font-semibold text-white shadow-md"
          >
            ← Cửa hàng
          </Link>
          <div className="pointer-events-auto flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white/90">
              {activeIndex + 1}/{videos.length}
            </span>
            <button
              type="button"
              onClick={() => setMobileRecOpen(true)}
              className="inline-flex min-h-9 items-center px-3 py-1.5 rounded-full bg-indigo-600/95 backdrop-blur-md border border-indigo-400/40 text-xs font-semibold text-white shadow-md"
            >
              Gợi ý AI
            </button>
          </div>
        </div>

        {/* Scroll Snap Container */}
        <div
          ref={containerRef}
          className="h-full w-full overflow-y-scroll snap-y snap-mandatory scroll-smooth no-scrollbar"
          style={{ scrollbarWidth: 'none' }}
        >
          {videos.map((video, idx) => {
            const shop = shopDirectory[video.shop_id];
            const isActive = idx === activeIndex && isTabVisible;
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
                  onSwipeNext={() => scrollToIndex(idx + 1)}
                  onSwipePrev={() => scrollToIndex(idx - 1)}
                />
              </div>
            );
          })}
        </div>

        {/* Desktop Prev/Next buttons */}
        <div className="hidden lg:flex flex-col gap-2 absolute right-5 top-1/2 -translate-y-1/2 z-30">
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Video trước"
            className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-white backdrop-blur-md border border-white/15 transition"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
            </svg>
          </button>
          <span className="text-[11px] text-white/60 text-center font-mono">
            {activeIndex + 1}/{videos.length}
          </span>
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex === videos.length - 1}
            aria-label="Video tiếp theo"
            className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-white backdrop-blur-md border border-white/15 transition"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Điều hướng dưới"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur-md border-t border-white/10 flex items-center justify-around py-2 px-2"
        >
          <Link href="/" className="flex flex-col items-center gap-0.5 text-white/70 hover:text-white text-[11px] font-medium px-2 py-1">
            <span>Cửa hàng</span>
          </Link>
          <Link href="/video" className="flex flex-col items-center gap-0.5 text-indigo-400 text-[11px] font-bold px-2 py-1">
            <span>Video</span>
          </Link>
          <Link href="/ai" className="flex flex-col items-center gap-0.5 text-white/70 hover:text-white text-[11px] font-medium px-2 py-1">
            <span>Trợ lý AI</span>
          </Link>
          <Link href="/gio-hang" className="flex flex-col items-center gap-0.5 text-white/70 hover:text-white text-[11px] font-medium px-2 py-1">
            <span>Giỏ hàng</span>
          </Link>
          <Link href="/tai-khoan" className="flex flex-col items-center gap-0.5 text-white/70 hover:text-white text-[11px] font-medium px-2 py-1">
            <span>Tài khoản</span>
          </Link>
        </nav>
      </div>

      {/* Desktop Right Recommendations Panel */}
      <aside className="hidden xl:flex w-80 shrink-0 flex-col border-l border-white/10 bg-[#08090D] p-5 overflow-y-auto">
        <RecommendedProducts
          limit={5}
          variant="panel"
          title="Gợi ý theo video"
        />
        <Link
          href="/ai"
          className="mt-4 w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white text-center transition"
        >
          Mở Trợ lý Mua sắm AI →
        </Link>
      </aside>

      {/* Mobile Recommendations Sheet */}
      {mobileRecOpen && (
        <div className="xl:hidden fixed inset-0 z-50 flex items-end justify-center">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileRecOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gợi ý AI theo video"
            className="relative z-10 w-full max-w-md bg-slate-900 rounded-t-3xl border-t border-white/10 p-4 max-h-[82vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-white">Gợi ý sản phẩm</span>
              <button
                type="button"
                onClick={() => setMobileRecOpen(false)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                ✕
              </button>
            </div>
            <RecommendedProducts limit={5} variant="panel" title="Sản phẩm gợi ý" />
          </div>
        </div>
      )}
    </div>
  );
}
