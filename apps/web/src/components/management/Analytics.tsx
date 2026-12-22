'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { useBusinessQuery } from '@/lib/api/use-business-query';

type RevenuePoint = { period: string; amount: string };
export type Revenue = {
  gross: string;
  undated_count: number;
  undated_gross: string;
  daily: RevenuePoint[];
  monthly: RevenuePoint[];
};

export const ORDER_STATUSES = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
};

export type AdminDashboardData = {
  users: number;
  sellers: number;
  shops: number;
  products: number;
  videos: number;
  orders: number;
  pending_applications: number;
  revenue: Revenue;
};

export type SellerAnalytics = {
  revenue: Revenue;
  orders: number;
  statuses: Record<keyof typeof ORDER_STATUSES, number>;
  videos: number;
  stock: { products: number; units: number; out_of_stock: number; low_stock: number };
  best_sellers: { product_id: string; name: string; quantity: number }[];
};

const timeZone = 'Asia/Ho_Chi_Minh';
const sellerChannel = 'smartshop-seller-orders';
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function reportMoney(amount: string) {
  return currency.format(BigInt(amount));
}

export function reportTime(value: string) {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone }).format(new Date(value));
}

export function notifySellerOrderChanged() {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(sellerChannel);
  channel.postMessage('changed');
  channel.close();
}

export function useSellerAnalytics() {
  const query = useBusinessQuery<SellerAnalytics>('/seller/analytics');
  const { refresh } = query;
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(sellerChannel);
    channel.addEventListener('message', refresh);
    return () => channel.close();
  }, [refresh]);
  return query;
}

export function QueryNotice({ loading, error, retry }: { loading: boolean; error?: string; retry: () => void }) {
  if (loading) return <p className="py-4 text-sm text-slate-600" role="status">Đang tải…</p>;
  if (!error) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 py-4">
      <p className="text-sm text-red-700" role="alert">{error}</p>
      <Button variant="outline" size="sm" onClick={retry}>Thử lại</Button>
    </div>
  );
}

export function RevenueChart({ revenue }: { revenue: Revenue }) {
  const [period, setPeriod] = useState<'daily' | 'monthly'>('daily');
  const points = revenue[period];
  const max = points.reduce((value, point) => Math.max(value, Number(point.amount)), 0);

  return (
    <section aria-labelledby="revenue-title" className="mb-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="revenue-title" className="font-semibold text-[var(--color-text)]">Doanh thu gộp từ đơn đã giao</h2>
          <p className="mt-1 text-2xl font-bold text-indigo-700">{reportMoney(revenue.gross)}</p>
          <p className="mt-1 text-sm text-slate-600">Theo ngày giao tại Việt Nam · {period === 'daily' ? '14 ngày' : '12 tháng'}</p>
        </div>
        <div className="flex gap-1 rounded-xl bg-gray-100 p-1" aria-label="Kỳ báo cáo">
          <Button variant={period === 'daily' ? 'primary' : 'ghost'} size="sm" aria-pressed={period === 'daily'} onClick={() => setPeriod('daily')}>Ngày</Button>
          <Button variant={period === 'monthly' ? 'primary' : 'ghost'} size="sm" aria-pressed={period === 'monthly'} onClick={() => setPeriod('monthly')}>Tháng</Button>
        </div>
      </div>
      {max === 0 && <p className="text-sm text-slate-600">Chưa có doanh thu trong kỳ này.</p>}
      <div className="overflow-x-auto">
        <ul className="flex min-w-[30rem] items-end gap-2" aria-label="Biểu đồ doanh thu">
          {points.map(point => {
            const label = period === 'daily'
              ? point.period.slice(5).split('-').reverse().join('/')
              : point.period.slice(2).split('-').reverse().join('/');
            const description = label + ' · ' + reportMoney(point.amount);
            const amount = Number(point.amount);
            return (
              <li key={point.period} className="min-w-0 flex-1 text-center" title={description} aria-label={description}>
                <div className="flex h-28 items-end border-b border-slate-200" aria-hidden="true">
                  <div className="w-full rounded-t bg-indigo-500" style={{ height: max > 0 ? (100 * amount / max) + '%' : 0 }} />
                </div>
                <span className="mt-1 block text-[11px] text-slate-600">{label}</span>
              </li>
            );
          })}
        </ul>
      </div>
      {revenue.undated_count > 0 && (
        <p className="mt-4 text-sm text-slate-600">
          Tổng doanh thu gồm {revenue.undated_count} đơn đã giao chưa có mốc thời gian ({reportMoney(revenue.undated_gross)}).
          Các đơn này chưa thể phân vào biểu đồ.
        </p>
      )}
    </section>
  );
}
