"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Input, Button } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';

export default function LoginPage() {
  const router = useRouter();
  const { success, error: showError } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; general?: string }>({});

  function validate() {
    const newErrors: typeof errors = {};
    if (!email) newErrors.email = 'Vui lòng nhập email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) newErrors.email = 'Email không hợp lệ.';
    if (!password) newErrors.password = 'Vui lòng nhập mật khẩu.';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    setErrors({});
    await new Promise(r => setTimeout(r, 1000));
    // Demo: reject wrong password, accept anything else
    if (password === 'wrong') {
      setErrors({ general: 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.' });
      showError('Đăng nhập thất bại.');
      setLoading(false);
      return;
    }
    success('Đăng nhập thành công! (Demo)');
    router.push('/');
  }

  async function handleDemoLogin() {
    setLoading(true);
    await new Promise(r => setTimeout(r, 600));
    success('Đăng nhập demo thành công!');
    router.push('/');
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-indigo-600 flex items-center justify-center">
              <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z" /></svg>
            </div>
            <h1 className="text-2xl font-black text-slate-900">Chào mừng trở lại</h1>
            <p className="mt-2 text-sm text-slate-500">Đăng nhập vào tài khoản SmartShop AI</p>
          </div>

          {/* Demo notice */}
          <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 p-4">
            <p className="text-xs font-semibold text-amber-700 mb-2">🔧 Chế độ Demo</p>
            <p className="text-xs text-amber-600">Nhập bất kỳ email/mật khẩu hợp lệ để đăng nhập demo. Backend chưa được kết nối.</p>
            <button onClick={handleDemoLogin} disabled={loading}
              className="mt-3 w-full rounded-lg bg-amber-100 border border-amber-300 py-2 text-xs font-bold text-amber-800 hover:bg-amber-200 transition disabled:opacity-50">
              Đăng nhập nhanh (Demo)
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {errors.general && (
              <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{errors.general}</div>
            )}
            <Input label="Email" type="email" id="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="ban@example.com" error={errors.email} required autoComplete="email" />
            <div>
              <Input label="Mật khẩu" type="password" id="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" error={errors.password} required autoComplete="current-password" />
              <div className="mt-1.5 text-right">
                <Link href="/quen-mat-khau" className="text-xs font-medium text-indigo-600 hover:text-indigo-700 transition">Quên mật khẩu?</Link>
              </div>
            </div>
            <Button type="submit" fullWidth loading={loading} size="lg">Đăng nhập</Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            Chưa có tài khoản?{' '}
            <Link href="/dang-ky" className="font-semibold text-indigo-600 hover:text-indigo-700 transition">Đăng ký ngay</Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
