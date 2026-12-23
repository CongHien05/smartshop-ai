'use client';

import { reportTime } from '@/components/management/Analytics';
import { DetailFields, ManagementDirectory, type ManagementRow } from '@/components/management/ManagementDirectory';

const actions: Record<string, string> = {
  approve_seller: 'Duyệt đăng ký Seller', reject_seller: 'Từ chối đăng ký Seller', hide_content: 'Ẩn nội dung',
  suspend_account: 'Đình chỉ tài khoản', reactivate_account: 'Kích hoạt lại tài khoản',
  create_category: 'Tạo danh mục',
};
const types: Record<string, string> = {
  product: 'Sản phẩm', video: 'Video', product_review: 'Đánh giá', seller_application: 'Đăng ký người bán', profile: 'Tài khoản',
  category: 'Danh mục',
};
type Audit = ManagementRow & {
  actor_id: string; actor_name: string | null; action: string; target_id: string; target_type: string; request_id: string;
};

export default function AdminAuditPage() {
  return (
    <ManagementDirectory<Audit> title="Nhật ký quản trị" kind="audit" searchLabel="Quản trị viên hoặc mã đối tượng"
      filters={[{ key: 'status', label: 'Hành động', options: actions }]}
      columns={[
        { label: 'Thời điểm', render: row => reportTime(row.created_at) },
        { label: 'Quản trị viên', render: row => row.actor_name || row.actor_id },
        { label: 'Hành động', render: row => actions[row.action] ?? row.action },
        { label: 'Đối tượng', render: row => types[row.target_type] ?? row.target_type },
      ]}
      details={row => <DetailFields fields={[
        ['Quản trị viên', row.actor_name || row.actor_id], ['Mã quản trị viên', row.actor_id],
        ['Hành động', actions[row.action] ?? row.action],
        ['Đối tượng', types[row.target_type] ?? row.target_type], ['Mã đối tượng', row.target_id],
        ['Thời điểm', reportTime(row.created_at)], ['Mã yêu cầu', row.request_id],
      ]} />}
    />
  );
}
