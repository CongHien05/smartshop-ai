"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { hasActiveOrders, useOrderQuery } from '@/lib/api/order-refresh';

import { formatVND, formatDate, orderStatusLabel, paymentMethodLabel } from '@/lib/utils';
import { EmptyState, Badge, Button } from '@/components/ui/index';
import type { OrderStatus, OrderSummary, Page } from '@/lib/types';

const STATUS_TABS: { key: OrderStatus | 'all'; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'confirmed', label: 'Đã xác nhận' },
  { key: 'shipping', label: 'Đang giao' },
  { key: 'delivered', label: 'Đã giao' },
  { key: 'cancelled', label: 'Đã hủy' },
];

const statusVariant: Record<OrderStatus, 'default' | 'warning' | 'info' | 'primary' | 'success' | 'error'> = {
  pending: 'warning',
  confirmed: 'info',
  shipping: 'primary',
  delivered: 'success',
  cancelled: 'default',
};

export default function OrdersPage() {
  const [activeTab, setActiveTab] = useState<OrderStatus | 'all'>('all');

  const initial = useOrderQuery<Page<OrderSummary>>('/orders' + (activeTab === 'all' ? '' : '?status=' + activeTab), hasActiveOrders);
  const filtered = initial.data?.items ?? [];

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-3xl w-full px-4 py-6 lg:px-8">
        <h1 className="text-2xl font-black text-slate-900 mb-6">Đơn hàng của tôi</h1>
        <Button size="sm" variant="outline" onClick={initial.refresh}>Làm mới</Button>
        {initial.error && (
          <div className="mb-4 flex items-center gap-3">
            <p role="status" className="text-sm text-slate-600">{initial.error}</p>
            <Button variant="outline" size="sm" onClick={initial.refresh}>Thử lại</Button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 overflow-x-auto pb-1 mb-6" role="tablist" aria-label="Lọc theo trạng thái">
          {STATUS_TABS.map(tab => (
            <button
              key={tab.key}
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${activeTab === tab.key ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Orders */}
        {initial.loading ? (
          <p role="status" className="py-6 text-sm text-slate-600">Đang tải đơn hàng…</p>
        ) : !initial.data ? null : filtered.length === 0 ? (
          <EmptyState
            icon={<svg className="w-14 h-14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>}
            title="Chưa có đơn hàng"
            description={activeTab === 'all' ? 'Bạn chưa có đơn hàng nào.' : `Không có đơn hàng ${STATUS_TABS.find(t => t.key === activeTab)?.label?.toLowerCase()}.`}
            action={<Link href="/san-pham" className="inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition">Mua sắm ngay</Link>}
            className="bg-white rounded-2xl border border-slate-100"
          />
        ) : (
          <div className="space-y-4" role="tabpanel">
            {filtered.map(order => {

              return (
                <div key={order.id} className="rounded-2xl border border-slate-100 bg-white overflow-hidden hover:border-indigo-200 hover:shadow-sm transition-all">
                  <div className="flex items-center justify-between px-5 py-3 bg-slate-50 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-slate-500">#{order.id.slice(-8).toUpperCase()}</span>
                      <span className="text-slate-200">·</span>
                      <span className="text-xs text-slate-500">{order.shop_id}</span>
                    </div>
                    <Badge variant={statusVariant[order.status]}>{orderStatusLabel(order.status)}</Badge>
                  </div>
                  <div className="px-5 py-4 flex items-center justify-between gap-4 flex-wrap">
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Đặt ngày {formatDate(order.created_at)}</p>
                      <p className="text-xs text-slate-500">{paymentMethodLabel(order.payment_method)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-black text-indigo-700">{formatVND(order.total_amount)}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{order.currency}</p>
                    </div>
                    <Link href={`/don-hang/${order.id}`} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition">
                      Xem chi tiết
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
