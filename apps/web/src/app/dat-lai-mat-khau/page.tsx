"use client";

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Input, Button } from '@/components/ui/index';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? searchParams.get('code') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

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
    await new Promise((r) => setTimeout(r, 800));
    setDone(true);
    setLoading(false);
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
          {token ? 'Xác nhận phiên khôi phục thành công. Nhập mật khẩu mới bên dưới.' : 'Tạo mật khẩu mới cho tài khoản SmartShop AI'}
        </p>
      </div>

      <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-700 font-medium">
        Chế độ Demo — Chưa kết nối Supabase Auth thực tế.
      </div>

      {done ? (
        <div className="rounded-2xl bg-green-50 border border-green-200 p-6 text-center">
          <p className="font-semibold text-green-800">Đã cập nhật mật khẩu (Demo)</p>
          <p className="mt-2 text-sm text-green-700">Bạn có thể sử dụng mật khẩu mới để đăng nhập.</p>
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
