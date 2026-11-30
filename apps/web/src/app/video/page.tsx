"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_VIDEO_CARDS, MOCK_SHOPS, MOCK_PRODUCT_CARDS } from '@/lib/mocks';
import { formatRelativeTime, formatDuration } from '@/lib/utils';

export default function VideoFeedPage() {
  const [activeId, setActiveId] = useState<string | null>(null);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-7xl w-full px-4 py-6 lg:px-8">
        <div className="mb-8">
          <p className="text-sm font-bold text-indigo-600">XEM NGAY</p>
          <h1 className="mt-1 text-2xl font-black text-slate-900">Video Shopping</h1>
          <p className="mt-1.5 text-sm text-slate-500">Khám phá sản phẩm qua video ngắn của các Seller</p>
        </div>

        <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
          <p className="text-xs text-amber-700 font-medium">🔧 Chế độ Demo — Video thực chưa có, hiển thị placeholder. Nhấn vào video để xem chi tiết sản phẩm gắn kèm.</p>
        </div>

        {/* Video grid */}
        <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {MOCK_VIDEO_CARDS.map(video => {
            const shop = MOCK_SHOPS.find(s => s.id === video.shop_id);
            const isActive = activeId === video.id;
            return (
              <article key={video.id} className="group">
                <button
                  onClick={() => setActiveId(isActive ? null : video.id)}
                  className="w-full text-left"
                  aria-expanded={isActive}
                  aria-label={video.caption ?? 'Video Shopping'}
                >
                  {/* Video thumbnail */}
                  <div className="relative overflow-hidden rounded-2xl bg-slate-900 aspect-[9/16]">
                    {/* Play button */}
                    <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-900 flex items-center justify-center">
                      <div className={`w-14 h-14 rounded-full flex items-center justify-center transition ${isActive ? 'bg-indigo-600' : 'bg-white/15 group-hover:bg-white/25'}`}>
                        {isActive ? (
                          <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" /></svg>
                        ) : (
                          <svg className="w-6 h-6 text-white ml-1" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7L8 5z" /></svg>
                        )}
                      </div>
                    </div>
                    {/* Duration */}
                    {video.duration_ms && (
                      <div className="absolute top-3 right-3 bg-black/60 rounded-full px-2 py-0.5 text-[10px] font-bold text-white">
                        {formatDuration(video.duration_ms)}
                      </div>
                    )}
                    {/* Bottom overlay */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4">
                      <p className="text-xs text-white/70">{shop?.name}</p>
                      <p className="mt-0.5 text-xs font-semibold text-white leading-4 line-clamp-2">{video.caption}</p>
                    </div>
                  </div>
                </button>

                {/* Meta */}
                <div className="mt-3 px-1">
                  <p className="text-xs text-slate-400">{formatRelativeTime(video.published_at)}</p>
                </div>

                {/* Expanded: products */}
                {isActive && (
                  <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50 p-3">
                    <p className="text-xs font-bold text-indigo-700 mb-2">Sản phẩm trong video</p>
                    <VideoProducts videoId={video.id} />
                    <Link href={`/video/${video.id}`} className="mt-3 flex items-center justify-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition">
                      Xem chi tiết video →
                    </Link>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function VideoProducts({ videoId }: { videoId: string }) {
  // Mock: show products associated with the video
  const videoProductMap: Record<string, string[]> = {
    'vid-01': ['prod-01'], 'vid-02': ['prod-02', 'prod-11'], 'vid-03': ['prod-03'],
    'vid-04': ['prod-04'], 'vid-05': ['prod-06'], 'vid-06': ['prod-09'],
  };
  const productIds = videoProductMap[videoId] ?? [];
  const products = MOCK_PRODUCT_CARDS.filter(p => productIds.includes(p.id));

  if (products.length === 0) return <p className="text-xs text-indigo-500">Chưa có sản phẩm gắn kèm.</p>;

  return (
    <div className="space-y-2">
      {products.map(p => (
        <Link key={p.id} href={`/san-pham/${p.id}`} className="flex items-center gap-2 rounded-lg bg-white p-2 hover:bg-indigo-50 transition">
          <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center shrink-0" aria-hidden="true">
            <span className="text-sm font-black text-indigo-300">{p.name.charAt(0)}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 truncate">{p.name}</p>
            <p className="text-xs text-indigo-600 font-bold">{(Number(p.price_amount) / 1000).toLocaleString('vi-VN')}K ₫</p>
          </div>
          <svg className="w-3.5 h-3.5 text-slate-300 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
        </Link>
      ))}
    </div>
  );
}
