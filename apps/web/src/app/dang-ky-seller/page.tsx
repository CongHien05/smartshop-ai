"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Card, Button, Badge } from '@/components/ui/index';
import { requestBusiness } from '@/lib/api/commerce';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/components/auth/AuthProvider';
import { useSellerApplication } from '@/lib/api/seller-application';

export default function SellerApplicationPage() {
  const { success, error } = useToast();
  const { profile, status: authStatus } = useAuth();
  const query = useSellerApplication();
  const application = query.data?.application;
  const isSeller = Boolean(profile?.roles.includes('seller'));
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await requestBusiness('/seller-applications', { method: 'POST' });
      query.refresh();
      success('Đã gửi đơn đăng ký Người bán.');
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'Không thể gửi đơn.');
      query.refresh();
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

        {authStatus === 'loading' || query.loading ? (
          <Card><p role="status">Đang tải trạng thái hồ sơ…</p></Card>
        ) : authStatus !== 'authenticated' ? (
          <Card><Link href="/dang-nhap">Đăng nhập để xem hồ sơ</Link></Card>
        ) : query.error && !query.data ? (
          <Card><p role="alert">{query.error}</p><Button onClick={query.refresh}>Thử lại</Button></Card>
        ) : application?.status === 'pending' || application?.status === 'approved' || isSeller ? (
          <Card>
            <div className="text-center py-6">
              <Badge variant={application?.status === 'approved' || isSeller ? 'success' : 'warning'}>
                {application?.status === 'approved' || isSeller ? 'Đã duyệt' : 'Đang chờ duyệt'}
              </Badge>
              <h2 className="mt-4 text-xl font-bold text-slate-900">
                {application?.status === 'approved' || isSeller ? 'Hồ sơ Người bán đã được duyệt' : 'Đã tiếp nhận hồ sơ Người bán'}
              </h2>
              <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
                {application?.status === 'approved' || isSeller ? 'Bạn có thể sử dụng Cổng Người bán khi quyền được đồng bộ.' : 'Quản trị viên sẽ xem xét hồ sơ của bạn trong thời gian sớm nhất.'}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  href="/tai-khoan"
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Về hồ sơ cá nhân
                </Link>
                {isSeller && <Link
                  href="/seller"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition"
                >
                  Mở Cổng Người bán
                </Link>}
                <Button variant="outline" onClick={query.refresh}>Làm mới</Button>
              </div>
            </div>
          </Card>
        ) : (
          <Card>
            {application?.status === 'rejected' && (
              <div className="mb-4">
                <Badge variant="default">Bị từ chối</Badge>
                <p className="mt-2 text-sm text-slate-500">Hồ sơ đã bị từ chối. Bạn có thể gửi lại đơn đăng ký.</p>
              </div>
            )}
            {query.error && <p role="alert">{query.error}</p>}
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div className="flex justify-end gap-3 pt-2">
                <Link
                  href="/tai-khoan"
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
                >
                  Hủy
                </Link>
                <Button type="submit" loading={loading} disabled={Boolean(query.error) || !query.data}>
                  {application?.status === 'rejected' ? 'Gửi lại đơn đăng ký' : 'Gửi đơn đăng ký'}
                </Button>
              </div>
            </form>
            <Button variant="outline" onClick={query.refresh}>Làm mới</Button>
          </Card>
        )}
      </main>
      <Footer />
    </div>
  );
}
