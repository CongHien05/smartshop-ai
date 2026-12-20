"use client";

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Input, Button, Spinner } from '@/components/ui/index';
import { describeApiError, webAuthApi } from '@/lib/api/client';

type RecoveryVerifyState = 'verifying' | 'ready' | 'invalid';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const [verifyState, setVerifyState] = useState<RecoveryVerifyState>('verifying');
  const [verifyError, setVerifyError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const verifiedOnceRef = useRef(false);

  useEffect(() => {
    if (verifiedOnceRef.current) return;
    verifiedOnceRef.current = true;

    async function runRecoveryVerification() {
      const hashStr = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : '';
      const hashParams = new URLSearchParams(hashStr);

      const urlErr =
        searchParams.get('error_description') ??
        searchParams.get('error') ??
        hashParams.get('error_description') ??
        hashParams.get('error');

      const tokenHash =
        searchParams.get('token_hash') ??
        searchParams.get('token') ??
        hashParams.get('token_hash') ??
        undefined;
      const code = searchParams.get('code') ?? undefined;
      const accessToken = hashParams.get('access_token') ?? undefined;
      const refreshToken = hashParams.get('refresh_token') ?? undefined;
      const type = searchParams.get('type') ?? hashParams.get('type') ?? undefined;

      // Xóa ngay token/code khỏi thanh địa chỉ để không lưu lại trong history/referrer
      if (typeof window !== 'undefined' && (window.location.search || window.location.hash)) {
        window.history.replaceState(null, '', window.location.pathname);
      }

      await Promise.resolve();

      if (urlErr) {
        setVerifyError('Liên kết khôi phục không hợp lệ, đã được sử dụng hoặc đã hết hạn.');
        setVerifyState('invalid');
        return;
      }

      if (!tokenHash && !code && !(accessToken && refreshToken)) {
        setVerifyError(
          'Thiếu thông tin xác minh khôi phục mật khẩu. Vui lòng mở trực tiếp liên kết từ email khôi phục.'
        );
        setVerifyState('invalid');
        return;
      }

      const res = await webAuthApi.establishRecoverySession({
        token_hash: tokenHash,
        code,
        access_token: accessToken,
        refresh_token: refreshToken,
        type,
      });

      if (!res.ok) {
        setVerifyError(describeApiError(res.error));
        setVerifyState('invalid');
        return;
      }
      setVerifyState('ready');
    }

    void runRecoveryVerification();
  }, [searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError('Mật khẩu mới phải có ít nhất 8 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    setError('');

    const res = await webAuthApi.resetPassword(password);
    setLoading(false);

    if (!res.ok) {
      const msg = describeApiError(res.error);
      if (res.error.code === 'AUTH_RECOVERY_INVALID') {
        setVerifyError(msg);
        setVerifyState('invalid');
        return;
      }
      setError(msg);
      return;
    }

    setDone(true);
  }

  return (
    <div className="w-full max-w-sm">
      <div className="text-center mb-8">
        <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-indigo-100 flex items-center justify-center">
          <svg className="w-7 h-7 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <h1 className="text-2xl font-black text-slate-900">Đặt lại mật khẩu</h1>
        <p className="mt-2 text-sm text-slate-500">
          {verifyState === 'ready'
            ? 'Xác nhận phiên khôi phục thành công. Nhập mật khẩu mới bên dưới.'
            : 'Tạo mật khẩu mới cho tài khoản SmartShop AI'}
        </p>
      </div>

      {verifyState === 'verifying' ? (
        <div className="rounded-2xl bg-white border border-slate-100 p-8 text-center shadow-sm">
          <Spinner size="md" className="mx-auto" />
          <p className="mt-4 text-sm font-medium text-slate-600">
            Đang xác minh liên kết khôi phục mật khẩu...
          </p>
        </div>
      ) : verifyState === 'invalid' ? (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-6 text-center" role="alert">
          <p className="font-semibold text-red-800">Không thể đặt lại mật khẩu</p>
          <p className="mt-2 text-sm text-red-700">{verifyError}</p>
          <Link
            href="/quen-mat-khau"
            className="mt-4 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition"
          >
            Yêu cầu liên kết khôi phục mới
          </Link>
        </div>
      ) : done ? (
        <div className="rounded-2xl bg-green-50 border border-green-200 p-6 text-center">
          <p className="font-semibold text-green-800">Đã cập nhật mật khẩu thành công</p>
          <p className="mt-2 text-sm text-green-700">
            Phiên khôi phục đã được đóng an toàn. Bạn có thể sử dụng mật khẩu mới để đăng nhập.
          </p>
          <Link
            href="/dang-nhap"
            className="mt-4 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition"
          >
            Đăng nhập ngay
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700" role="alert">
              {error}
            </div>
          )}
          <Input
            label="Mật khẩu mới"
            type="password"
            id="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Ít nhất 8 ký tự"
            required
            autoComplete="new-password"
          />
          <Input
            label="Xác nhận mật khẩu"
            type="password"
            id="confirm-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Nhập lại mật khẩu mới"
            required
            autoComplete="new-password"
          />
          <Button type="submit" fullWidth loading={loading} size="lg">
            Lưu mật khẩu mới
          </Button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Suspense fallback={<div className="w-full max-w-sm h-64 rounded-2xl bg-slate-100 animate-pulse" />}>
          <ResetPasswordForm />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
