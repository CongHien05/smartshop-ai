'use client';

import { Badge } from '@/components/ui';
import { ORDER_STATUSES, QueryNotice, reportMoney, reportTime } from '@/components/management/Analytics';
import { DetailFields, ManagementDirectory, type ManagementRow } from '@/components/management/ManagementDirectory';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { orderStatusColor } from '@/lib/utils';

type Order = ManagementRow & { status: keyof typeof ORDER_STATUSES; buyer_name: string; shop_name: string; total_amount: string };
type OrderDetailsData = {
  id: string; buyer_id: string; shop_name: string; status: Order['status']; total_amount: string; payment_method: string;
  created_at: string; delivered_at: string | null; shipping_name: string; shipping_phone: string; shipping_address: string;
  items: { product_id: string; product_name: string; unit_price: string; quantity: number }[];
};

function OrderDetails({ id }: { id: string }) {
  const result = useBusinessQuery<OrderDetailsData>('/admin/management/orders/' + encodeURIComponent(id));
  const order = result.data;
  if (!order) return <QueryNotice loading={result.loading} error={result.error} retry={result.refresh} />;

  return (
    <>
      <DetailFields fields={[
        ['Mã đơn', order.id], ['Mã người mua', order.buyer_id], ['Cửa hàng', order.shop_name],
        ['Trạng thái', ORDER_STATUSES[order.status]], ['Tổng tiền', reportMoney(order.total_amount)],
        ['Thanh toán', order.payment_method === 'demo_cod' ? 'Thanh toán khi nhận hàng' : 'Đã thanh toán (demo)'],
        ['Ngày đặt', reportTime(order.created_at)],
        ['Ngày giao', order.delivered_at ? reportTime(order.delivered_at) : 'Chưa ghi nhận'],
        ['Người nhận', order.shipping_name], ['Điện thoại', order.shipping_phone], ['Địa chỉ', order.shipping_address],
      ]} />
      <h3 className="mt-4 font-semibold">Sản phẩm trong đơn</h3>
      <ul className="mt-2 divide-y divide-slate-100 text-sm">
        {order.items.map(item => <li className="flex justify-between gap-3 py-2" key={item.product_id}>
          <span>{item.product_name} × {item.quantity}</span><span>{reportMoney(item.unit_price)}</span>
        </li>)}
        {order.items.length === 0 && <li className="py-2 text-slate-600">Không có sản phẩm.</li>}
      </ul>
    </>
  );
}

export default function AdminOrdersPage() {
  return (
    <ManagementDirectory<Order> title="Quản lý đơn hàng" kind="orders" searchLabel="Mã đơn, khách hàng, số điện thoại hoặc cửa hàng"
      filters={[{ key: 'status', label: 'Trạng thái', options: ORDER_STATUSES }]}
      columns={[
        { label: 'Mã đơn', render: row => <span className="font-mono text-xs">{row.id.slice(0, 8)}…{row.id.slice(-4)}</span> },
        { label: 'Người mua', render: row => row.buyer_name },
        { label: 'Cửa hàng', render: row => row.shop_name },
        { label: 'Ngày đặt', render: row => reportTime(row.created_at) },
        { label: 'Trạng thái', render: row => <Badge className={orderStatusColor(row.status)}>{ORDER_STATUSES[row.status]}</Badge> },
        { label: 'Tổng tiền', render: row => <strong>{reportMoney(row.total_amount)}</strong> },
      ]}
      details={row => <OrderDetails id={row.id} />}
    />
  );
}
