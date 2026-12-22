'use client';

import { useState } from 'react';
import { Button, Badge } from '@/components/ui';
import { reportMoney, reportTime } from '@/components/management/Analytics';
import { DetailFields, ManagementDirectory, type ManagementRow } from '@/components/management/ManagementDirectory';
import { commerceApi } from '@/lib/api/commerce';

const tabs = { products: 'Sản phẩm', videos: 'Video', reviews: 'Đánh giá' };
type Tab = keyof typeof tabs;

const labels: Record<string, string> = {
  active: 'Đang bán', draft: 'Bản nháp', hidden: 'Seller đã ẩn', moderated: 'Admin đã ẩn',
  public: 'Công khai', ready: 'Sẵn sàng', pending: 'Chờ xử lý', rejected: 'Bị từ chối',
};
const filters: Record<Tab, string[]> = {
  products: ['active', 'draft', 'hidden', 'moderated'],
  videos: ['public', 'ready', 'pending', 'rejected', 'moderated'],
  reviews: ['public', 'moderated'],
};

type Content = ManagementRow & {
  hidden_at: string | null; shop_name?: string; name?: string; caption?: string | null; price_amount?: string;
  body?: string; product_name?: string; buyer_name?: string | null; stars?: number;
};

export default function AdminContentPage() {
  const [tab, setTab] = useState<Tab>('products');
  const heading = (row: Content) => row.name || row.caption || row.body || 'Video chưa có chú thích';
  const context = (row: Content) => row.shop_name || row.product_name || '—';

  return (
    <ManagementDirectory<Content> key={tab} title="Kiểm duyệt nội dung" kind={tab} searchLabel="Tên, nội dung hoặc mã"
      tabs={<div className="mb-6 flex w-fit gap-1 rounded-xl bg-gray-100 p-1" aria-label="Loại nội dung">
        {(Object.keys(tabs) as Tab[]).map(item => (
          <Button key={item} size="sm" variant={item === tab ? 'primary' : 'ghost'} aria-pressed={item === tab} onClick={() => setTab(item)}>
            {tabs[item]}
          </Button>
        ))}
      </div>}
      filters={[{ key: 'status', label: 'Trạng thái', options: Object.fromEntries(filters[tab].map(key => [key, labels[key]])) }]}
      columns={[
        { label: tabs[tab], render: row => <strong className="line-clamp-2 max-w-80">{heading(row)}</strong> },
        { label: tab === 'reviews' ? 'Sản phẩm' : 'Cửa hàng', render: context },
        { label: 'Trạng thái', render: row => <Badge>{labels[row.status] ?? row.status}</Badge> },
      ]}
      details={row => <DetailFields fields={[
        ['Mã nội dung', row.id], [tabs[tab], heading(row)], [tab === 'reviews' ? 'Sản phẩm' : 'Cửa hàng', context(row)],
        ['Trạng thái', labels[row.status] ?? row.status], ['Ngày tạo', reportTime(row.created_at)],
        ...(row.price_amount ? [['Giá bán', reportMoney(row.price_amount)] as const] : []),
        ...(row.stars ? [['Điểm đánh giá', row.stars + '/5'] as const, ['Người đánh giá', row.buyer_name || 'Chưa đặt tên'] as const] : []),
      ]} />}
      actions={row => row.hidden_at ? [] : [{
        label: 'Ẩn', description: 'Ẩn nội dung này khỏi người mua?', success: 'Đã ẩn nội dung.',
        run: () => tab === 'reviews' ? commerceApi.hideReview(row.id)
          : commerceApi.patchAdminContentVisibility(row.id, tab === 'products' ? 'product' : 'video', false),
      }]}
    />
  );
}
