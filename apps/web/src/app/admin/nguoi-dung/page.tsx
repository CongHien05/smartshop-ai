'use client';

import type { AdminUserSummary, Page } from '@/lib/types';

import { useBusinessQuery } from '@/lib/api/use-business-query';

import { formatDate } from '@/lib/utils';
import { Badge } from '@/components/ui';

const ROLE_LABELS: Record<string, string> = {
  customer: 'Khách hàng',
  seller: 'Người bán',
  admin: 'Quản trị',
};

function roleBadge(role: string) {
  if (role === 'admin') return <Badge variant="error">{ROLE_LABELS[role] ?? role}</Badge>;
  if (role === 'seller') return <Badge variant="info">{ROLE_LABELS[role] ?? role}</Badge>;
  return <Badge variant="default">{ROLE_LABELS[role] ?? role}</Badge>;
}

export default function AdminUsersPage() {
  const initial = useBusinessQuery<Page<AdminUserSummary>>('/admin/users');
  const users = initial.data?.items ?? [];
  if (initial.loading || initial.error) return <p className="p-6" role="status">{initial.error ?? 'Đang tải…'}</p>;
  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Người dùng</h1>
        <p className="text-sm text-[var(--color-muted)] mt-1">{users.length} tài khoản</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">
                <th className="px-6 py-3 text-left">ID</th>
                <th className="px-6 py-3 text-left">Tên hiển thị</th>
                <th className="px-6 py-3 text-left">Vai trò</th>
                <th className="px-6 py-3 text-left">Ngày tạo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 font-mono text-xs text-[var(--color-muted)]">
                    {user.id.slice(0, 8)}...
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0">
                        <span className="text-sm font-bold text-indigo-600">
                          {(user.display_name ?? 'U').charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <span className="font-medium text-[var(--color-text)]">
                        {user.display_name ?? '—'}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1">
                      {user.roles.map((role) => (
                        <span key={role}>{roleBadge(role)}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-[var(--color-muted)]">
                    {formatDate(user.created_at)}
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
