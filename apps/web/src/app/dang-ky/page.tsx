"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Input, Button } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/components/auth/AuthProvider';

export default function RegisterPage() {
  const router = useRouter();
  const { signUp } = useAuth();
  const { success, error: showError } = useToast();
  const [form, setForm] = useState({ displayName: '', email: '', password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function validate() {
    const e: Record<string, string> = {};
    if (!form.displayName.trim() || form.displayName.trim().length < 2) {
      e.displayName = 'Tên hiển thị phải có ít nhất 2 ký tự.';
    }
    if (!form.email.trim()) e.email = 'Vui lòng nhập email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Email không hợp lệ.';
    if (!form.password) e.password = 'Vui lòng nhập mật khẩu.';
    else if (form.password.length < 8) e.password = 'Mật khẩu phải ít nhất 8 ký tự.';
    if (!form.confirm) e.confirm = 'Vui lòng xác nhận mật khẩu.';
    else if (form.password !== form.confirm) e.confirm = 'Mật khẩu xác nhận không khớp.';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    setErrors({});

    const res = await signUp({
      displayName: form.displayName.trim(),
      email: form.email.trim(),
      password: form.password,
    });

    if (!res.ok) {
      setErrors({ general: res.message });
      showError(res.message);
      setLoading(false);
      return;
    }

    if (res.requiresEmailConfirmation) {
      setConfirmationPending(true);
      setLoading(false);
      success('Đã ghi nhận đăng ký. Vui lòng kiểm tra email để xác nhận.');
      return;
    }

    success('Đăng ký và đăng nhập thành công!');
    router.replace('/tai-khoan');
  }

  const setField = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-indigo-600 flex items-center justify-center">
              <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z" />
              </svg>
            </div>
            <h1 className="text-2xl font-black text-slate-900">Tạo tài khoản</h1>
            <p className="mt-2 text-sm text-slate-500">Tham gia SmartShop AI ngay hôm nay</p>
          </div>

          {confirmationPending ? (
            <div className="rounded-2xl bg-green-50 border border-green-200 p-6 text-center">
              <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <p className="font-semibold text-green-800">Đã tiếp nhận yêu cầu đăng ký</p>
              <p className="mt-2 text-sm text-green-700">
                Nếu email <strong>{form.email.trim()}</strong> chưa được đăng ký, hệ thống đã gửi liên kết kích hoạt tới hộp thư của bạn. Vui lòng xác nhận email trước khi đăng nhập.
              </p>
              <Link
                href="/dang-nhap"
                className="mt-4 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
              >
                Đến trang đăng nhập
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {errors.general && (
                <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                  {errors.general}
                </div>
              )}
              <Input
                label="Tên hiển thị"
                id="displayName"
                value={form.displayName}
                onChange={setField('displayName')}
                placeholder="Nguyễn Văn A"
                error={errors.displayName}
                required
                autoComplete="name"
              />
              <Input
                label="Email"
                type="email"
                id="email"
                value={form.email}
                onChange={setField('email')}
                placeholder="ban@example.com"
                error={errors.email}
                required
                autoComplete="email"
              />
              <Input
                label="Mật khẩu"
                type="password"
                id="password"
                value={form.password}
                onChange={setField('password')}
                placeholder="Tối thiểu 8 ký tự"
                error={errors.password}
                required
                autoComplete="new-password"
              />
              <Input
                label="Xác nhận mật khẩu"
                type="password"
                id="confirm"
                value={form.confirm}
                onChange={setField('confirm')}
                placeholder="Nhập lại mật khẩu"
                error={errors.confirm}
                required
                autoComplete="new-password"
              />
              <Button type="submit" fullWidth loading={loading} size="lg">
                Đăng ký
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-slate-500">
            Đã có tài khoản?{' '}
            <Link href="/dang-nhap" className="font-semibold text-indigo-600 hover:text-indigo-700 transition">
              Đăng nhập
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
