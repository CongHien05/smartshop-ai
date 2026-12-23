'use client';

import { Badge } from '@/components/ui';
import { reportTime } from '@/components/management/Analytics';
import { DetailFields, ManagementDirectory, type ManagementAction, type ManagementRow } from '@/components/management/ManagementDirectory';
import { commerceApi } from '@/lib/api/commerce';

const statuses = { pending: 'Đang chờ', approved: 'Đã duyệt', rejected: 'Từ chối' };
type Application = ManagementRow & {
  status: keyof typeof statuses;
  customer_id: string;
  applicant_name: string | null;
  reviewer_name: string | null;
  reviewed_at: string | null;
};

export default function AdminApplicationsPage() {
  function decision(row: Application, value: 'approved' | 'rejected'): ManagementAction {
    const approve = value === 'approved';
    const name = row.applicant_name || row.customer_id;
    return {
      label: approve ? 'Duyệt' : 'Từ chối',
      description: approve ? 'Cấp quyền Người bán và mở cửa hàng cho ' + name + '?' : 'Từ chối đơn của ' + name + '?',
      success: approve ? 'Đã duyệt đơn đăng ký.' : 'Đã từ chối đơn đăng ký.',
      run: () => commerceApi.patchAdminSellerApplication(row.id, value),
    };
  }

  return (
    <ManagementDirectory<Application> title="Đăng ký người bán" kind="applications" searchLabel="Tên người nộp, mã tài khoản hoặc mã đơn"
      filters={[{ key: 'status', label: 'Trạng thái', options: statuses }]}
      columns={[
        { label: 'Người nộp', render: row => <strong>{row.applicant_name || 'Chưa đặt tên'}</strong> },
        { label: 'Ngày nộp', render: row => reportTime(row.created_at) },
        { label: 'Trạng thái', render: row => <Badge variant={row.status === 'pending' ? 'warning' : row.status === 'approved' ? 'success' : 'error'}>{statuses[row.status]}</Badge> },
      ]}
      details={row => <DetailFields fields={[
        ['Người nộp', row.applicant_name || 'Chưa đặt tên'], ['Mã tài khoản', row.customer_id],
        ['Mã đơn đăng ký', row.id], ['Ngày nộp', reportTime(row.created_at)],
        ['Trạng thái', statuses[row.status]], ['Người xử lý', row.reviewer_name || '—'],
        ['Thời điểm xử lý', row.reviewed_at ? reportTime(row.reviewed_at) : '—'],
      ]} />}
      actions={row => row.status === 'pending' ? [decision(row, 'approved'), decision(row, 'rejected')] : []}
    />
  );
}
