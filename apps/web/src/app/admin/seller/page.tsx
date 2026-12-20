'use client';

import { useState } from 'react';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { commerceApi } from '@/lib/api/commerce';
import { formatDate } from '@/lib/utils';
import { Button, Badge, Dialog } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import type { SellerApplication, Page } from '@/lib/types';

type AppStatus = SellerApplication['status'];

const STATUS_TABS: { key: 'all' | AppStatus; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Đang chờ' },
  { key: 'approved', label: 'Đã duyệt' },
  { key: 'rejected', label: 'Từ chối' },
];

function appStatusBadge(status: string) {
  if (status === 'approved') return <Badge variant="success">Đã duyệt</Badge>;
  if (status === 'pending') return <Badge variant="warning">Đang chờ</Badge>;
  if (status === 'rejected') return <Badge variant="error">Từ chối</Badge>;
  return <Badge>{status}</Badge>;
}

type Decision = { id: string; action: 'approved' | 'rejected' };

export default function AdminSellerPage() {
  const initial = useBusinessQuery<Page<SellerApplication>>('/admin/seller-applications');
  const [changed, setApps] = useState<SellerApplication[]>();
  const apps = changed ?? initial.data?.items ?? [];
  const [statusFilter, setStatusFilter] = useState<'all' | AppStatus>('all');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [processing, setProcessing] = useState(false);
  const { addToast: showToast } = useToast();

  const filtered = statusFilter === 'all' ? apps : apps.filter((a) => a.status === statusFilter);

  const handleDecision = async () => {
    if (!decision) return;
    setProcessing(true);
    try {
      const saved = await commerceApi.patchAdminSellerApplication(decision.id, decision.action);
      setApps(apps.map(a => a.id === saved.id ? saved : a));
      showToast(
        decision.action === 'approved'
          ? 'Đã duyệt đơn đăng ký.'
          : 'Đã từ chối đơn đăng ký.',
        'success'
      );
    } catch {
      showToast('Có lỗi xảy ra. Thử lại sau.', 'error');
    } finally {
      setProcessing(false);
      setDecision(null);
    }
  };

  if (initial.loading || initial.error) return <p className="p-6" role="status">{initial.error ?? 'Đang tải…'}</p>;
  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Đăng ký Seller</h1>
        <p className="text-sm text-[var(--color-muted)] mt-1">
          {apps.filter((a) => a.status === 'pending').length} đơn đang chờ duyệt
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-6 w-fit">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setStatusFilter(tab.key)}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              statusFilter === tab.key
                ? 'bg-white text-[var(--color-text)] shadow-sm'
                : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide">
                <th className="px-6 py-3 text-left">Mã đơn</th>
                <th className="px-6 py-3 text-left">Người dùng</th>
                <th className="px-6 py-3 text-left">Ngày nộp</th>
                <th className="px-6 py-3 text-left">Trạng thái</th>
                <th className="px-6 py-3 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-[var(--color-muted)]">
                    Không có đơn nào.
                  </td>
                </tr>
              ) : (
                filtered.map((app) => (
                  <tr key={app.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 font-mono text-xs text-[var(--color-muted)]">
                      {app.id.slice(0, 8)}...
                    </td>
                    <td className="px-6 py-4 text-[var(--color-text)]">
                      {app.customer_id.slice(0, 12)}...
                    </td>
                    <td className="px-6 py-4 text-[var(--color-muted)]">
                      {formatDate(app.created_at)}
                    </td>
                    <td className="px-6 py-4">{appStatusBadge(app.status)}</td>
                    <td className="px-6 py-4 text-right">
                      {app.status === 'pending' && (
                        <div className="flex gap-2 justify-end">
                          <Button
                            size="sm"
                            onClick={() => setDecision({ id: app.id, action: 'approved' })}
                          >
                            Duyệt
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDecision({ id: app.id, action: 'rejected' })}
                          >
                            Từ chối
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirm dialog */}
      <Dialog
        open={!!decision}
        onClose={() => setDecision(null)}
        title={decision?.action === 'approved' ? 'Duyệt đơn đăng ký' : 'Từ chối đơn đăng ký'}
      >
        <p className="text-sm text-[var(--color-muted)] mb-6">
          {decision?.action === 'approved'
            ? 'Bạn có chắc muốn duyệt đơn đăng ký này? Người dùng sẽ được nâng lên quyền Seller.'
            : 'Bạn có chắc muốn từ chối đơn đăng ký này?'}
        </p>
        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={() => setDecision(null)} disabled={processing}>
            Hủy
          </Button>
          <Button
            variant={decision?.action === 'approved' ? 'primary' : 'danger'}
            onClick={handleDecision}
            loading={processing}
          >
            {decision?.action === 'approved' ? 'Duyệt' : 'Từ chối'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
