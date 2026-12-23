'use client';

import Link from 'next/link';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import type { Page } from '@/lib/types';
import { QueryNotice, RevenueChart, reportTime, type AdminDashboardData } from '@/components/management/Analytics';
import { Badge } from '@/components/ui';

const STATS = [
  {
    label: 'Người dùng',
    key: 'users',
    icon: (
      <svg className="w-6 h-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
      </svg>
    ),
    href: '/admin/nguoi-dung',
    color: 'bg-blue-50',
  },
  {
    label: 'Chờ duyệt Seller',
    key: 'pending_applications',
    icon: (
      <svg className="w-6 h-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    href: '/admin/seller',
    color: 'bg-amber-50',
  },
  {
    label: 'Đơn hàng',
    key: 'orders',
    icon: (
      <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
    ),
    href: '/admin/don-hang',
    color: 'bg-green-50',
  },
  {
    label: 'Người bán',
    key: 'sellers',
    icon: (
      <svg className="w-6 h-6 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    ),
    href: '/admin/cua-hang',
    color: 'bg-purple-50',
  },
  {
    label: 'Cửa hàng', key: 'shops', href: '/admin/cua-hang', color: 'bg-purple-50',
    icon: <svg className="size-6 text-purple-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 10v10h16V10M3 10l2-6h14l2 6M9 20v-6h6v6" /></svg>,
  },
  {
    label: 'Sản phẩm', key: 'products', href: '/admin/noi-dung', color: 'bg-blue-50',
    icon: <svg className="size-6 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3 3 7v10l9 4 9-4V7l-9-4Zm0 8L3 7m9 4 9-4m-9 4v10" /></svg>,
  },
  {
    label: 'Video', key: 'videos', href: '/admin/noi-dung', color: 'bg-amber-50',
    icon: <svg className="size-6 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 6h12v12H4zM16 10l5-3v10l-5-3" /></svg>,
  },
] as const;

function appStatusBadge(status: string) {
  if (status === 'approved') return <Badge variant="success">Đã duyệt</Badge>;
  if (status === 'pending') return <Badge variant="warning">Chờ duyệt</Badge>;
  if (status === 'rejected') return <Badge variant="error">Từ chối</Badge>;
  return <Badge>{status}</Badge>;
}

export default function AdminDashboard() {
  const dashboard = useBusinessQuery<AdminDashboardData>('/admin/dashboard');
  const apps = useBusinessQuery<Page<{ id: string; applicant_name: string | null; created_at: string; status: string }>>('/admin/management/applications?limit=3');
  const recentApps = apps.data?.items ?? [];

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Tổng quan quản trị</h1>
        <p className="text-sm text-[var(--color-muted)] mt-1">Chào mừng, Quản trị viên!</p>
      </div>

      {/* Stats */}
      <QueryNotice loading={dashboard.loading} error={dashboard.error} retry={dashboard.refresh} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {STATS.map(stat => (
          <Link
            key={stat.label}
            href={stat.href}
            className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:shadow-md transition-shadow"
          >
            <div className={`w-12 h-12 ${stat.color} rounded-xl flex items-center justify-center mb-3`}>
              {stat.icon}
            </div>
            <p className="text-2xl font-bold text-[var(--color-text)]">{dashboard.data?.[stat.key] ?? '—'}</p>
            <p className="text-sm text-[var(--color-muted)] mt-0.5">{stat.label}</p>
          </Link>
        ))}
      </div>

      {dashboard.data && <RevenueChart revenue={dashboard.data.revenue} />}

      {/* Quick links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
        {[
          { href: '/admin/seller', label: 'Duyệt đăng ký', color: 'bg-amber-500' },
          { href: '/admin/nguoi-dung', label: 'Quản lý người dùng', color: 'bg-blue-600' },
          { href: '/admin/noi-dung', label: 'Kiểm duyệt nội dung', color: 'bg-red-500' },
          { href: '/admin/don-hang', label: 'Theo dõi đơn hàng', color: 'bg-green-600' },
        ].map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`${link.color} text-white text-sm font-medium text-center py-3 px-4 rounded-xl hover:opacity-90 transition-opacity`}
          >
            {link.label}
          </Link>
        ))}
      </div>

      {/* Recent applications */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-[var(--color-text)]">Đăng ký người bán gần đây</h2>
          <Link href="/admin/seller" className="text-sm text-indigo-600 hover:underline">
            Xem tất cả →
          </Link>
        </div>
        <div className="px-6"><QueryNotice loading={apps.loading} error={apps.error} retry={apps.refresh} /></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">
                <th className="px-6 py-3 text-left">ID</th>
                <th className="px-6 py-3 text-left">Người dùng</th>
                <th className="px-6 py-3 text-left">Ngày nộp</th>
                <th className="px-6 py-3 text-left">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {recentApps.map((app) => (
                <tr key={app.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 font-mono text-xs text-[var(--color-muted)]">
                    {app.id.slice(0, 8)}...
                  </td>
                  <td className="px-6 py-4 text-[var(--color-text)]">
                    {app.applicant_name || 'Chưa đặt tên'}
                  </td>
                  <td className="px-6 py-4 text-[var(--color-muted)]">
                    {reportTime(app.created_at)}
                  </td>
                  <td className="px-6 py-4">{appStatusBadge(app.status)}</td>
                </tr>
              ))}
              {apps.data && recentApps.length === 0 && <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-600">Chưa có hồ sơ đăng ký người bán.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
