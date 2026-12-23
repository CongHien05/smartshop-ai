"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { getInitials } from '@/lib/utils';
import { Card, Button, Input, Badge } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import RequireRole from '@/components/auth/RequireRole';
import { useAuth } from '@/components/auth/AuthProvider';
import { useSellerApplication } from '@/lib/api/seller-application';

function ProfileContent() {
  const { profile, updateDisplayName, reloadSession } = useAuth();
  const application = useSellerApplication();
  const sellerStatus = application.data?.application?.status;
  const { success, error: showError } = useToast();
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [nameError, setNameError] = useState('');

  if (!profile) return null;

  async function handleSave() {
    const trimmed = displayName.trim();
    if (!trimmed) {
      setNameError('Tên không được để trống.');
      return;
    }
    setLoading(true);
    setNameError('');

    const res = await updateDisplayName(trimmed);
    setLoading(false);

    if (!res.ok) {
      setNameError(res.message);
      showError(res.message);
      return;
    }

    setDisplayName(res.profile.display_name ?? trimmed);
    setEditing(false);
    success('Đã cập nhật tên hiển thị.');
  }

  async function handleRefreshRoles() {
    setRefreshing(true);
    await reloadSession();
    application.refresh();
    setRefreshing(false);
    success('Đã đồng bộ hồ sơ và quyền mới nhất từ máy chủ.');
  }

  const roleLabel: Record<string, string> = {
    customer: 'Khách hàng',
    seller: 'Người bán',
    admin: 'Quản trị viên',
  };
  const roleVariant: Record<string, 'default' | 'primary' | 'success' | 'warning'> = {
    customer: 'default',
    seller: 'primary',
    admin: 'warning',
  };

  const isBuyer = profile.roles.includes('customer') || profile.roles.includes('seller');
  const isSeller = profile.roles.includes('seller');
  const isAdmin = profile.roles.includes('admin');

  const quickLinks: { href: string; label: string; desc: string }[] = [];
  if (isBuyer) {
    quickLinks.push(
      { href: '/don-hang', label: 'Đơn hàng của tôi', desc: 'Xem lịch sử và theo dõi đơn hàng' },
      { href: '/gio-hang', label: 'Giỏ hàng', desc: 'Xem và quản lý giỏ hàng' },
      { href: '/dia-chi', label: 'Địa chỉ giao hàng', desc: 'Quản lý địa chỉ nhận hàng' }
    );
  }
  if (isBuyer && !isSeller) {
    quickLinks.push({
      href: '/dang-ky-seller',
      label: 'Đăng ký Người bán',
      desc: sellerStatus === 'pending' ? 'Hồ sơ đang chờ duyệt' : sellerStatus === 'rejected' ? 'Hồ sơ bị từ chối' : sellerStatus === 'approved' ? 'Hồ sơ đã duyệt' : application.error ? 'Không thể cập nhật trạng thái' : application.loading ? 'Đang cập nhật hồ sơ…' : 'Mở cửa hàng trên SmartShop AI',
    });
  }
  if (isSeller) {
    quickLinks.push({
      href: '/seller',
      label: 'Cổng Người bán',
      desc: 'Quản lý sản phẩm, đơn hàng và video cửa hàng',
    });
  }
  if (isAdmin) {
    quickLinks.push({
      href: '/admin',
      label: 'Cổng Quản trị viên',
      desc: 'Xét duyệt Seller, kiểm duyệt nội dung và giám sát đơn hàng',
    });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-2xl w-full px-4 py-8 lg:px-8">
        <div className="flex items-center justify-between gap-3 mb-6">
          <h1 className="text-2xl font-black text-slate-900">Hồ sơ cá nhân</h1>
          <Button size="xs" variant="outline" loading={refreshing} onClick={handleRefreshRoles}>
            Đồng bộ quyền (/me)
          </Button>
        </div>

        {/* Avatar + name */}
        <Card className="mb-4">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center text-2xl font-black text-white shrink-0">
              {getInitials(profile.display_name)}
            </div>
            <div className="min-w-0 flex-1">
              {editing ? (
                <div className="flex items-start gap-3">
                  <div className="flex-1">
                    <Input
                      id="displayName"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      error={nameError}
                      placeholder="Tên hiển thị"
                      aria-label="Tên hiển thị"
                    />
                  </div>
                  <div className="flex gap-2 mt-0.5 shrink-0">
                    <Button size="sm" onClick={handleSave} loading={loading}>
                      Lưu
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing(false);
                        setDisplayName(profile.display_name ?? '');
                        setNameError('');
                      }}
                    >
                      Hủy
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div>
                    <p className="font-bold text-slate-900 text-lg">
                      {profile.display_name ?? 'Chưa đặt tên'}
                    </p>
                    <p className="text-sm text-slate-500 break-all">ID: {profile.id}</p>
                  </div>
                  <button
                    onClick={() => {
                      setDisplayName(profile.display_name ?? '');
                      setNameError('');
                      setEditing(true);
                    }}
                    className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                    aria-label="Chỉnh sửa tên"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {profile.roles.map((r) => (
                  <Badge key={r} variant={roleVariant[r] ?? 'default'}>
                    {roleLabel[r] ?? r}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Quick links */}
        <Card>
          <h2 className="font-bold text-slate-900 mb-4">Truy cập nhanh</h2>
          <nav className="space-y-1">
            {quickLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between px-4 py-3 rounded-xl hover:bg-slate-50 transition group"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 group-hover:text-indigo-700 transition">
                    {item.label}
                  </p>
                  <p className="text-xs text-slate-500">{item.desc}</p>
                </div>
                <svg className="w-4 h-4 text-slate-300 group-hover:text-indigo-500 transition" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            ))}
            <div className="border-t border-slate-100 pt-1 mt-1">
              <Link
                href="/dang-xuat"
                className="flex items-center gap-2 px-4 py-3 rounded-xl hover:bg-red-50 transition text-red-600"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                <span className="text-sm font-semibold">Đăng xuất</span>
              </Link>
            </div>
          </nav>
        </Card>
      </main>
      <Footer />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <RequireRole access="U">
      <ProfileContent />
    </RequireRole>
  );
}
