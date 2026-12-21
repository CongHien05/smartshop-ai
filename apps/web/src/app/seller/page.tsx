'use client';

import Link from 'next/link';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import type { SellerProduct, SellerVideo, OrderSummary, Page } from '@/lib/types';
import { formatVND, formatDate, orderStatusLabel, orderStatusColor } from '@/lib/utils';
import { Badge } from '@/components/ui';

const STATS = [
  {
    label: 'Sản phẩm',
    icon: (
      <svg className="w-6 h-6 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    ),
    href: '/seller/san-pham',
    color: 'bg-indigo-50',
  },
  {
    label: 'Đơn hàng',
    icon: (
      <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
    ),
    href: '/seller/don-hang',
    color: 'bg-green-50',
  },
  {
    label: 'Chờ xử lý',
    icon: (
      <svg className="w-6 h-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    href: '/seller/don-hang',
    color: 'bg-amber-50',
  },
  {
    label: 'Video',
    icon: (
      <svg className="w-6 h-6 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.069A1 1 0 0121 8.867v6.266a1 1 0 01-1.447.902L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
      </svg>
    ),
    href: '/seller/video',
    color: 'bg-purple-50',
  },
];

export default function SellerDashboard() {
  const products = useBusinessQuery<Page<SellerProduct>>('/seller/products');
  const orders = useBusinessQuery<Page<OrderSummary>>('/seller/orders');
  const videos = useBusinessQuery<Page<SellerVideo>>('/seller/videos');
  const recentOrders = orders.data?.items.slice(0, 4) ?? [];
  const values = [products.data?.items.length, orders.data?.items.length, orders.data?.items.filter(item => item.status === 'pending').length, videos.data?.items.length];
  const failure = products.error ?? orders.error ?? videos.error;

  return (
    <div className="max-w-5xl mx-auto">
      {/* Welcome */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Tổng quan</h1>
        <p className="text-[var(--color-muted)] mt-1">Chào mừng trở lại, Người bán!</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {failure && <p role="alert">{failure}</p>}
        {STATS.map((stat, index) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:shadow-md transition-shadow"
          >
            <div className={`w-12 h-12 ${stat.color} rounded-xl flex items-center justify-center mb-3`}>
              {stat.icon}
            </div>
            <p className="text-2xl font-bold text-[var(--color-text)]">{values[index] ?? '—'}</p>
            <p className="text-sm text-[var(--color-muted)] mt-0.5">{stat.label}</p>
          </Link>
        ))}
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-3 mb-8">
        <Link
          href="/seller/san-pham"
          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Thêm sản phẩm
        </Link>
        <Link
          href="/seller/video"
          className="flex items-center gap-2 px-4 py-2.5 bg-purple-600 text-white text-sm font-medium rounded-xl hover:bg-purple-700 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
          Tải video
        </Link>
      </div>

      {/* Recent orders */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-[var(--color-text)]">Đơn hàng gần đây</h2>
          <Link href="/seller/don-hang" className="text-sm text-indigo-600 hover:underline">
            Xem tất cả →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">
                <th className="px-6 py-3 text-left">Mã đơn</th>
                <th className="px-6 py-3 text-left">Ngày</th>
                <th className="px-6 py-3 text-left">Trạng thái</th>
                <th className="px-6 py-3 text-right">Tổng tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {recentOrders.map((order) => (
                <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <Link href={`/don-hang/${order.id}`} className="text-indigo-600 hover:underline font-mono text-xs">
                      {order.id.slice(0, 8)}...
                    </Link>
                  </td>
                  <td className="px-6 py-4 text-[var(--color-muted)]">
                    {formatDate(order.created_at)}
                  </td>
                  <td className="px-6 py-4">
                    <Badge variant={orderStatusColor(order.status) as 'default' | 'success' | 'warning' | 'error' | 'info'}>
                      {orderStatusLabel(order.status)}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-right font-semibold text-[var(--color-text)]">
                    {formatVND(order.total_amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
