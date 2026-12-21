'use client';

import React from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';

export default function VideoDetailError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex flex-col min-h-screen bg-[var(--color-bg)]">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div role="alert" className="max-w-md w-full rounded-2xl border border-red-200 bg-white p-6 text-center shadow-xs">
          <h1 className="text-lg font-bold text-slate-900">Không thể tải trang video</h1>
          <p className="mt-2 text-sm text-slate-600">
            Kết nối tới máy chủ bị gián đoạn hoặc quá thời gian phản hồi. Vui lòng thử lại.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="min-h-10 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition"
            >
              Thử lại
            </button>
            <Link
              href="/video"
              className="inline-flex min-h-10 items-center px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition"
            >
              Về Video Feed
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
