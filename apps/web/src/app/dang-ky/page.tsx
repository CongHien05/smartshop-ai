"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Input, Button } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';

export default function RegisterPage() {
  const router = useRouter();
  const { success } = useToast();
  const [form, setForm] = useState({ displayName: '', email: '', password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function validate() {
    const e: Record<string, string> = {};
    if (!form.displayName.trim()) e.displayName = 'Vui lòng nhập tên hiển thị.';
    if (!form.email) e.email = 'Vui lòng nhập email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Email không hợp lệ.';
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
    await new Promise(r => setTimeout(r, 1000));
    success('Đăng ký thành công! (Demo) — Vui lòng đăng nhập.');
    router.push('/dang-nhap');
  }

  const setField = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [key]: e.target.value }));

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-indigo-600 flex items-center justify-center">
              <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z" /></svg>
            </div>
            <h1 className="text-2xl font-black text-slate-900">Tạo tài khoản</h1>
            <p className="mt-2 text-sm text-slate-500">Tham gia SmartShop AI ngay hôm nay</p>
          </div>

          <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
            <p className="text-xs text-amber-700 font-medium">🔧 Chế độ Demo — Dữ liệu không được lưu thực tế</p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input label="Tên hiển thị" id="displayName" value={form.displayName} onChange={setField('displayName')} placeholder="Nguyễn Văn A" error={errors.displayName} required autoComplete="name" />
            <Input label="Email" type="email" id="email" value={form.email} onChange={setField('email')} placeholder="ban@example.com" error={errors.email} required autoComplete="email" />
            <Input label="Mật khẩu" type="password" id="password" value={form.password} onChange={setField('password')} placeholder="Tối thiểu 8 ký tự" error={errors.password} required autoComplete="new-password" />
            <Input label="Xác nhận mật khẩu" type="password" id="confirm" value={form.confirm} onChange={setField('confirm')} placeholder="Nhập lại mật khẩu" error={errors.confirm} required autoComplete="new-password" />
            <Button type="submit" fullWidth loading={loading} size="lg">Đăng ký</Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            Đã có tài khoản?{' '}
            <Link href="/dang-nhap" className="font-semibold text-indigo-600 hover:text-indigo-700 transition">Đăng nhập</Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
