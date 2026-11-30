'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui';

export default function DangXuatPage() {
  const router = useRouter();

  useEffect(() => {
    // In real mode: call Supabase auth.signOut() here
    // Demo: just redirect after delay
    const timer = setTimeout(() => {
      router.replace('/');
    }, 1500);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--color-bg)]">
      <div className="text-center">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h1 className="text-xl font-semibold text-[var(--color-text)] mb-2">
          Đã đăng xuất thành công
        </h1>
        <p className="text-sm text-[var(--color-muted)] mb-6">
          Đang chuyển hướng về trang chủ...
        </p>
        <Spinner size="sm" />
      </div>
    </div>
  );
}
