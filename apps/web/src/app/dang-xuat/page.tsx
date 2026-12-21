'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/components/auth/AuthProvider';

type LogoutPhase = 'signing_out' | 'confirmed' | 'unconfirmed';

export default function DangXuatPage() {
  const router = useRouter();
  const { signOut } = useAuth();
  const [phase, setPhase] = useState<LogoutPhase>('signing_out');
  const executedRef = useRef(false);

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    let timer: ReturnType<typeof setTimeout> | undefined;
    signOut().then(({ revocationConfirmed }) => {
      setPhase(revocationConfirmed ? 'confirmed' : 'unconfirmed');
      timer = setTimeout(() => {
        router.replace('/');
      }, revocationConfirmed ? 1400 : 3200);
    });

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [signOut, router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--color-bg)] px-4">
      <div className="text-center max-w-md">
        {phase === 'signing_out' ? (
          <>
            <div className="mx-auto mb-4 flex justify-center">
              <Spinner size="lg" />
            </div>
            <h1 className="text-xl font-semibold text-[var(--color-text)] mb-2">
              Đang kết thúc phiên đăng nhập...
            </h1>
            <p className="text-sm text-[var(--color-muted)]">
              Đang xóa thông tin xác thực cục bộ và thu hồi phiên trên máy chủ.
            </p>
          </>
        ) : phase === 'confirmed' ? (
          <>
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h1 className="text-xl font-semibold text-[var(--color-text)] mb-2">
              Đã đăng xuất thành công
            </h1>
            <p className="text-sm text-[var(--color-muted)] mb-6">
              Phiên cục bộ đã được xóa và refresh token đã được thu hồi. Đang chuyển hướng về trang chủ...
            </p>
            <Spinner size="sm" className="mx-auto" />
          </>
        ) : (
          <>
            <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3m0 4h.01M12 3l9 15H3L12 3z" />
              </svg>
            </div>
            <h1 className="text-xl font-semibold text-[var(--color-text)] mb-2">
              Đã kết thúc phiên trên trình duyệt
            </h1>
            <p className="text-sm text-[var(--color-muted)] mb-6">
              Thông tin xác thực cục bộ đã được xóa, nhưng chưa xác nhận được việc thu hồi refresh token trên máy chủ (AUTH_REVOCATION_UNCONFIRMED).
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
            >
              Về trang chủ ngay
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
