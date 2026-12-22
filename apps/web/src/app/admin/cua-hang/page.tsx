'use client';

import { reportMoney, reportTime } from '@/components/management/Analytics';
import { AccountState, DetailFields, ManagementDirectory, accountFilters, suspensionAction, type ManagementRow } from '@/components/management/ManagementDirectory';

type Shop = ManagementRow & {
  name: string; owner_id: string; owner_name: string | null; suspended_at: string | null; owner_admin: boolean;
  products: number; videos: number; orders: number; gross: string;
};

export default function AdminShopsPage() {
  return (
    <ManagementDirectory<Shop> title="Quản lý cửa hàng" kind="shops" searchLabel="Tên cửa hàng, chủ cửa hàng hoặc mã"
      filters={[accountFilters]}
      columns={[
        { label: 'Cửa hàng', render: row => <strong>{row.name}</strong> },
        { label: 'Chủ cửa hàng', render: row => row.owner_name || 'Chưa đặt tên' },
        { label: 'Trạng thái', render: row => <AccountState suspended={Boolean(row.suspended_at)} /> },
        { label: 'Sản phẩm', render: row => row.products },
        { label: 'Video', render: row => row.videos },
        { label: 'Đơn', render: row => row.orders },
        { label: 'Doanh thu', render: row => reportMoney(row.gross) },
      ]}
      details={row => <DetailFields fields={[
        ['Cửa hàng', row.name], ['Mã cửa hàng', row.id],
        ['Chủ cửa hàng', row.owner_name || 'Chưa đặt tên'], ['Mã chủ cửa hàng', row.owner_id],
        ['Ngày mở', reportTime(row.created_at)], ['Đình chỉ lúc', row.suspended_at ? reportTime(row.suspended_at) : '—'],
        ['Doanh thu đơn đã giao', reportMoney(row.gross)],
      ]} />}
      actions={row => row.owner_admin ? [] : [suspensionAction(row.owner_id, row.name, row.suspended_at, true)]}
    />
  );
}
