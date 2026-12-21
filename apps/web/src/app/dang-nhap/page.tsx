"use client";

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Input, Button } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/components/auth/AuthProvider';
import { resolvePostLoginRedirect } from '@/lib/auth/rbac';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn } = useAuth();
  const { success, error: showError } = useToast();

  const nextParam = searchParams.get('next');
  const reason = searchParams.get('reason');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; general?: string }>({});

  function validate() {
    const newErrors: typeof errors = {};
    if (!email.trim()) newErrors.email = 'Vui lòng nhập email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) newErrors.email = 'Email không hợp lệ.';
    if (!password) newErrors.password = 'Vui lòng nhập mật khẩu.';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    setErrors({});

    const res = await signIn(email.trim(), password);
    if (!res.ok) {
      setErrors({ general: res.message });
      showError(res.message);
      setLoading(false);
      return;
    }

    success('Đăng nhập thành công!');
    const target = resolvePostLoginRedirect(nextParam, res.profile);
    router.replace(target);
  }

  return (
    <div className="w-full max-w-sm">
      <div className="text-center mb-8">
        <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-indigo-600 flex items-center justify-center">
          <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z" />
          </svg>
        </div>
        <h1 className="text-2xl font-black text-slate-900">Chào mừng trở lại</h1>
        <p className="mt-2 text-sm text-slate-500">Đăng nhập vào tài khoản SmartShop AI</p>
      </div>

      {reason === 'expired' && !errors.general && (
        <div
          role="status"
          className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-800"
        >
          Phiên đăng nhập trước đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.
        </div>
      )}
      {(searchParams.has('error') || searchParams.has('error_code')) && (
        <p role="alert" className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          Liên kết xác nhận không hợp lệ hoặc đã hết hạn. Hãy kiểm tra email mới nhất.
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.general && (
          <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {errors.general}
          </div>
        )}
        <Input
          label="Email"
          type="email"
          id="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ban@example.com"
          error={errors.email}
          required
          autoComplete="email"
        />
        <div>
          <Input
            label="Mật khẩu"
            type="password"
            id="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            error={errors.password}
            required
            autoComplete="current-password"
          />
          <div className="mt-1.5 text-right">
            <Link
              href="/quen-mat-khau"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 transition"
            >
              Quên mật khẩu?
            </Link>
          </div>
        </div>
        <Button type="submit" fullWidth loading={loading} size="lg">
          Đăng nhập
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
        Chưa có tài khoản?{' '}
        <Link href="/dang-ky" className="font-semibold text-indigo-600 hover:text-indigo-700 transition">
          Đăng ký ngay
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Suspense fallback={<div className="w-full max-w-sm h-80 rounded-2xl bg-slate-100 animate-pulse" />}>
          <LoginForm />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
