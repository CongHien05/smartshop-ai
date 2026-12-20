"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Card, Button, Badge } from '@/components/ui/index';
import { requestBusiness } from '@/lib/api/commerce';
import { useToast } from '@/components/ui/Toast';

export default function SellerApplicationPage() {
  const { success, error } = useToast();
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await requestBusiness('/seller-applications', { method: 'POST' });
      setSubmitted(true);
      success('Đã gửi đơn đăng ký Người bán.');
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'Không thể gửi đơn.');
    } finally { setLoading(false); }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-2xl w-full px-4 py-8 lg:px-8">
        <nav className="flex items-center gap-2 text-sm text-slate-500 mb-6">
          <Link href="/tai-khoan" className="hover:text-indigo-600 transition">Hồ sơ cá nhân</Link>
          <span>/</span>
          <span className="text-slate-900 font-medium">Đăng ký Người bán</span>
        </nav>

        <h1 className="text-2xl font-black text-slate-900 mb-2">Đăng ký trở thành Người bán</h1>
        <p className="text-sm text-slate-500 mb-6">
          Mở cửa hàng trên SmartShop AI để đăng sản phẩm, video ngắn và tiếp cận khách hàng qua Trợ lý AI.
        </p>

        {submitted ? (
          <Card>
            <div className="text-center py-6">
              <Badge variant="warning">Đang chờ duyệt</Badge>
              <h2 className="mt-4 text-xl font-bold text-slate-900">Đã tiếp nhận hồ sơ Người bán</h2>
              <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
                Quản trị viên sẽ xem xét hồ sơ của bạn trong thời gian sớm nhất.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  href="/tai-khoan"
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Về hồ sơ cá nhân
                </Link>
                <Link
                  href="/seller"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition"
                >
                  Xem thử Cổng Người bán
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          <Card>
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div className="flex justify-end gap-3 pt-2">
                <Link
                  href="/tai-khoan"
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
                >
                  Hủy
                </Link>
                <Button type="submit" loading={loading}>
                  Gửi đơn đăng ký
                </Button>
              </div>
            </form>
          </Card>
        )}
      </main>
      <Footer />
    </div>
  );
}
