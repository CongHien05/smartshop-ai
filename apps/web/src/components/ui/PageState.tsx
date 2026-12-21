'use client';

import React from 'react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Đang tải danh sách sản phẩm"
      className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm animate-pulse"
        >
          <div className="aspect-square bg-slate-200/80" />
          <div className="p-4 space-y-2.5">
            <div className="h-3 w-1/3 rounded bg-slate-200" />
            <div className="h-4 w-5/6 rounded bg-slate-200" />
            <div className="h-5 w-1/2 rounded bg-slate-200" />
            <div className="h-9 w-full rounded-xl bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ErrorRetryCard({
  title = 'Không thể tải dữ liệu',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50/70 p-6 text-center max-w-lg mx-auto my-6"
    >
      <p className="text-base font-bold text-red-900">{title}</p>
      <p className="mt-1.5 text-sm text-red-700">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
        >
          Thử lại
        </button>
      )}
    </div>
  );
}

export function PageShellFallback({
  loading,
  error,
  loadingText = 'Đang tải dữ liệu…',
  onRetry,
}: {
  loading: boolean;
  error?: string;
  loadingText?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-4xl w-full px-4 py-12 lg:px-8">
        {error ? (
          <ErrorRetryCard message={error} onRetry={onRetry} />
        ) : (
          <div role="status" className="space-y-4 animate-pulse">
            <div className="h-8 w-52 rounded-xl bg-slate-200" />
            <div className="h-28 w-full rounded-2xl bg-slate-100" />
            <div className="h-28 w-full rounded-2xl bg-slate-100" />
            <p className="text-center text-sm text-slate-500 pt-2">{loading ? loadingText : ''}</p>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
