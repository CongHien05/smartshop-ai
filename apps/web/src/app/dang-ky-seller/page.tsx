"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Card, Input, Textarea, Button, Badge } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';

export default function SellerApplicationPage() {
  const { success } = useToast();
  const [shopName, setShopName] = useState('');
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ shopName?: string; description?: string }>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: { shopName?: string; description?: string } = {};
    if (!shopName.trim() || shopName.trim().length < 3) {
      nextErrors.shopName = 'Tên cửa hàng phải có ít nhất 3 ký tự.';
    }
    if (!description.trim() || description.trim().length < 10) {
      nextErrors.description = 'Mô tả cửa hàng phải có ít nhất 10 ký tự.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setLoading(true);
    await new Promise((r) => setTimeout(r, 700));
    setLoading(false);
    setSubmitted(true);
    success('Đã gửi đơn đăng ký Người bán (Demo).');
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

        <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-700 font-medium">
          Chế độ Demo — Yêu cầu sẽ được mô phỏng theo endpoint `POST /seller/applications`.
        </div>

        {submitted ? (
          <Card>
            <div className="text-center py-6">
              <Badge variant="warning">Đang chờ duyệt</Badge>
              <h2 className="mt-4 text-xl font-bold text-slate-900">Đã tiếp nhận hồ sơ cửa hàng &ldquo;{shopName}&rdquo;</h2>
              <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
                Quản trị viên sẽ xem xét hồ sơ của bạn trong thời gian sớm nhất. Bạn có thể xem giao diện duyệt ở trang Quản trị Demo.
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
              <Input
                label="Tên cửa hàng dự kiến"
                id="shop-name"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="Ví dụ: TechZone Official"
                error={errors.shopName}
                required
              />
              <Textarea
                label="Mô tả ngành hàng & sản phẩm"
                id="shop-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Giới thiệu ngắn về các mặt hàng bạn dự kiến kinh doanh..."
                rows={4}
                error={errors.description}
                required
              />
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
