'use client';

import React, { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Badge, Card, ErrorState, Spinner } from '@/components/ui';
import { useAuth } from './AuthProvider';
import {
  describeRequiredAccess,
  hasRequiredRole,
  type RequiredAccessLevel,
} from '@/lib/auth/rbac';

interface RequireRoleProps {
  access: RequiredAccessLevel;
  children: React.ReactNode;
  withShell?: boolean;
}

const ROLE_LABELS: Record<string, string> = {
  customer: 'Khách hàng',
  seller: 'Người bán',
  admin: 'Quản trị viên',
};

export default function RequireRole(props: RequireRoleProps) {
  return (
    <Suspense fallback={<p role="status">Đang kiểm tra quyền truy cập…</p>}>
      <RoleBoundary {...props} />
    </Suspense>
  );
}

function RoleBoundary({
  access,
  children,
  withShell = true,
}: RequireRoleProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, profile, error, sessionExpired, reloadSession } = useAuth();

  useEffect(() => {
    if (status === 'guest') {
      const params = new URLSearchParams();
      if (pathname) params.set('next', pathname);
      if (sessionExpired) params.set('reason', 'expired');
      router.replace(`/dang-nhap?${params.toString()}`);
    }
  }, [status, pathname, sessionExpired, router]);

  const wrap = (node: React.ReactNode) => {
    if (!withShell) return <>{node}</>;
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-12">{node}</main>
        <Footer />
      </div>
    );
  };

  if (status === 'loading') {
    return wrap(
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Spinner size="lg" />
        <p className="mt-4 text-sm font-medium text-slate-600">
          Đang kiểm tra phiên đăng nhập và quyền truy cập...
        </p>
      </div>
    );
  }

  if (status === 'error') {
    return wrap(
      <ErrorState
        title="Không thể xác minh quyền truy cập"
        description={
          error ??
          'Máy chủ xác thực hoặc API hồ sơ (/me) tạm thời không phản hồi. Vui lòng thử lại.'
        }
        onRetry={reloadSession}
      />
    );
  }

  if (status === 'guest' || !profile) {
    const loginHref = `/dang-nhap?next=${encodeURIComponent(pathname || '/')}${
      sessionExpired ? '&reason=expired' : ''
    }`;
    return wrap(
      <Card className="w-full max-w-md text-center">
        <Badge variant={sessionExpired ? 'warning' : 'primary'}>
          {sessionExpired ? 'Phiên đã hết hạn' : 'Yêu cầu đăng nhập'}
        </Badge>
        <h1 className="mt-3 text-xl font-bold text-slate-900">
          {sessionExpired
            ? 'Phiên đăng nhập của bạn đã hết hạn'
            : 'Vui lòng đăng nhập để tiếp tục'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Trang này yêu cầu quyền <strong>{describeRequiredAccess(access)}</strong>. Đang chuyển
          hướng tới trang đăng nhập...
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href={loginHref}
            className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
          >
            Đăng nhập ngay
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            Về trang chủ
          </Link>
        </div>
      </Card>
    );
  }

  if (!hasRequiredRole(profile, access)) {
    const canApplySeller =
      access === 'S' && profile.roles.includes('customer') && !profile.roles.includes('seller');

    return wrap(
      <Card className="w-full max-w-md text-center">
        <Badge variant="error">403 · Không đủ quyền truy cập</Badge>
        <h1 className="mt-3 text-xl font-bold text-slate-900">Truy cập bị từ chối</h1>
        <p className="mt-2 text-sm text-slate-500">
          Khu vực này chỉ dành cho vai trò <strong>{describeRequiredAccess(access)}</strong>.
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          <span className="text-xs text-slate-500">Vai trò hiện tại (/me):</span>
          {profile.roles.map((r) => (
            <Badge key={r} variant="default">
              {ROLE_LABELS[r] ?? r}
            </Badge>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {canApplySeller && (
            <Link
              href="/dang-ky-seller"
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
            >
              Đăng ký mở cửa hàng Seller
            </Link>
          )}
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            Về trang chủ
          </Link>
        </div>
      </Card>
    );
  }

  return <>{children}</>;
}
