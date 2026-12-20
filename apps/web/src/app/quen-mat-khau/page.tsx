"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Input, Button } from '@/components/ui/index';
import { describeApiError, webAuthApi } from '@/lib/api/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Vui lòng nhập email.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Email không hợp lệ.');
      return;
    }

    setLoading(true);
    setError('');

    const res = await webAuthApi.forgotPassword(trimmed);
    setLoading(false);

    if (!res.ok) {
      setError(describeApiError(res.error));
      return;
    }

    setSent(true);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-indigo-100 flex items-center justify-center">
              <svg className="w-7 h-7 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
            </div>
            <h1 className="text-2xl font-black text-slate-900">Quên mật khẩu</h1>
            <p className="mt-2 text-sm text-slate-500">Nhập email để nhận hướng dẫn đặt lại mật khẩu</p>
          </div>

          {sent ? (
            <div className="rounded-2xl bg-green-50 border border-green-200 p-6 text-center">
              <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <p className="font-semibold text-green-800">Đã tiếp nhận yêu cầu khôi phục</p>
              <p className="mt-2 text-sm text-green-700">
                Nếu email <strong>{email.trim()}</strong> tồn tại trong hệ thống, liên kết đặt lại mật khẩu sẽ được gửi tới hộp thư của bạn trong ít phút.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                label="Email"
                type="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                error={error}
                required
                autoComplete="email"
              />
              <Button type="submit" fullWidth loading={loading} size="lg">
                Gửi hướng dẫn
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-slate-500">
            <Link href="/dang-nhap" className="font-semibold text-indigo-600 hover:text-indigo-700 transition">
              ← Quay lại đăng nhập
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
