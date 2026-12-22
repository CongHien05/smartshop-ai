'use client';

import { Badge } from '@/components/ui';
import { reportTime } from '@/components/management/Analytics';
import { AccountState, DetailFields, ManagementDirectory, accountFilters, suspensionAction, type ManagementRow } from '@/components/management/ManagementDirectory';

const roles: Record<string, string> = { admin: 'Quản trị viên', seller: 'Người bán', customer: 'Khách hàng' };
type User = ManagementRow & { display_name: string | null; roles: string[]; updated_at: string; suspended_at: string | null };

export default function AdminUsersPage() {
  return (
    <ManagementDirectory<User> title="Quản lý người dùng" kind="users" searchLabel="Tên hoặc mã tài khoản"
      filters={[{ key: 'role', label: 'Vai trò', options: roles }, accountFilters]}
      columns={[
        { label: 'Người dùng', render: row => <strong>{row.display_name || 'Chưa đặt tên'}</strong> },
        { label: 'Vai trò', render: row => <div className="flex flex-wrap gap-1">{row.roles.map(role => <Badge key={role}>{roles[role] ?? role}</Badge>)}</div> },
        { label: 'Trạng thái', render: row => <AccountState suspended={Boolean(row.suspended_at)} /> },
        { label: 'Ngày tạo', render: row => reportTime(row.created_at) },
      ]}
      details={row => <DetailFields fields={[
        ['Tên hiển thị', row.display_name || 'Chưa đặt tên'],
        ['Mã tài khoản', row.id],
        ['Vai trò', row.roles.map(role => roles[role] ?? role).join(', ') || 'Chưa có vai trò'],
        ['Trạng thái', row.suspended_at ? 'Đã đình chỉ' : 'Hoạt động'],
        ['Ngày tạo', reportTime(row.created_at)],
        ['Cập nhật hồ sơ', reportTime(row.updated_at)],
        ...(row.suspended_at ? [['Đình chỉ lúc', reportTime(row.suspended_at)] as const] : []),
      ]} />}
      actions={row => row.roles.includes('admin') ? [] : [suspensionAction(row.id, row.display_name ?? row.id, row.suspended_at, row.roles.includes('seller'))]}
    />
  );
}
