'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { Badge, Button, Dialog } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { requestBusiness } from '@/lib/api/commerce';
import type { Page } from '@/lib/types';
import { QueryNotice } from './Analytics';

export type ManagementRow = { id: string; created_at: string; status: string };
export type ManagementAction = {
  label: string;
  description: string;
  success: string;
  run: () => Promise<unknown>;
};

export const accountFilters = {
  key: 'status', label: 'Trạng thái', options: { active: 'Hoạt động', suspended: 'Đã đình chỉ' },
};

export function AccountState({ suspended }: { suspended: boolean }) {
  return <Badge variant={suspended ? 'error' : 'success'}>{suspended ? 'Đã đình chỉ' : 'Hoạt động'}</Badge>;
}

export function DetailFields({ fields }: { fields: ReadonlyArray<readonly [string, ReactNode]> }) {
  return <dl className="divide-y divide-slate-100 text-sm">
    {fields.map(([label, value]) => <div key={label} className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr]">
      <dt className="font-medium text-slate-600">{label}</dt>
      <dd className="break-words text-slate-900">{value}</dd>
    </div>)}
  </dl>;
}

export function suspensionAction(id: string, name: string, suspendedAt: string | null, ownsShop: boolean): ManagementAction {
  const suspended = !suspendedAt;
  return {
    label: suspended ? 'Đình chỉ' : 'Kích hoạt lại',
    description: suspended
      ? 'Đình chỉ ' + name + ' và chặn các thao tác cần đăng nhập?' + (ownsShop ? ' Cửa hàng sẽ ẩn và việc xử lý đơn tạm dừng.' : '')
      : 'Kích hoạt lại quyền truy cập cho ' + name + '?' + (ownsShop ? ' Cửa hàng sẽ tiếp tục hiển thị và xử lý đơn theo trạng thái hiện tại.' : ''),
    success: suspended ? 'Đã đình chỉ tài khoản.' : 'Đã kích hoạt lại tài khoản.',
    run: () => requestBusiness('/admin/management/users/' + encodeURIComponent(id) + '/suspension', {
      method: 'PATCH', body: { suspended },
    }),
  };
}

type Filters = Record<string, string>;
type Column<Row> = { label: string; render: (row: Row) => ReactNode };
type Props<Row> = {
  title: string;
  kind: string;
  searchLabel: string;
  columns: Column<Row>[];
  filters?: { key: string; label: string; options: Record<string, string> }[];
  actions?: (row: Row) => ManagementAction[];
  details?: (row: Row) => ReactNode;
  tabs?: ReactNode;
};

const inputStyle = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-slate-900';

export function ManagementDirectory<Row extends ManagementRow>({
  title, kind, searchLabel, columns, filters, actions, details, tabs,
}: Props<Row>) {
  const [search, setSearch] = useState('');
  const [q, setQuery] = useState('');
  const [values, setValues] = useState<Filters>({});
  const [pages, setPages] = useState<string[]>([]);
  const [selected, setSelected] = useState<Row>();
  const [action, setAction] = useState<ManagementAction>();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const { addToast } = useToast();

  const params = new URLSearchParams({ limit: '20' });
  if (q) params.set('q', q);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
  }
  if (pages.length) params.set('cursor', pages[pages.length - 1]);
  const result = useBusinessQuery<Page<Row>>('/admin/management/' + kind + '?' + params.toString());
  const next = result.data?.next_cursor;
  const rows = result.data?.items ?? [];
  const hasActions = Boolean(actions || details);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(search.trim());
    setPages([]);
  }

  async function execute() {
    if (!action || saving) return;
    setSaving(true);
    setFailure('');
    try {
      await action.run();
      setAction(undefined);
      result.refresh();
      addToast(action.success, 'success');
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Không thể thực hiện thao tác.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold text-[var(--color-text)]">{title}</h1>
      {tabs}
      <form className="mb-4 flex flex-wrap items-end gap-3" onSubmit={submitSearch}>
        <label className="min-w-44 flex-1 text-sm font-medium text-slate-700">
          {searchLabel}
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} maxLength={120} className={inputStyle + ' mt-1'} />
        </label>
        <Button type="submit" size="sm">Tìm kiếm</Button>
        {filters?.map(filter => (
          <label key={filter.key} className="min-w-32 text-sm font-medium text-slate-700">
            {filter.label}
            <select
              value={values[filter.key] ?? ''}
              onChange={event => {
                setValues({ ...values, [filter.key]: event.target.value });
                setPages([]);
              }}
              className={inputStyle + ' mt-1'}
            >
              <option value="">Tất cả</option>
              {Object.entries(filter.options).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        ))}
      </form>

      <QueryNotice loading={result.loading} error={result.error} retry={result.refresh} />
      {result.data && (
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  {columns.map(column => <th key={column.label} scope="col" className="px-5 py-3">{column.label}</th>)}
                  {hasActions && <th scope="col" className="px-5 py-3 text-right">Hành động</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map(row => (
                  <tr key={row.id} className="hover:bg-gray-50">
                    {columns.map(column => <td key={column.label} className="px-5 py-4">{column.render(row)}</td>)}
                    {hasActions && (
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          {details && <Button variant="outline" size="sm" onClick={() => setSelected(row)}>Chi tiết</Button>}
                          {actions?.(row).map(item => (
                            <Button key={item.label} size="sm" variant="outline" onClick={() => { setFailure(''); setAction(item); }}>
                              {item.label}
                            </Button>
                          ))}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={columns.length + Number(hasActions)} className="px-5 py-12 text-center text-slate-600">Không có kết quả phù hợp.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {(pages.length > 0 || next) && (
            <div className="flex items-center justify-between gap-3 border-t border-gray-100 p-4">
              <Button variant="outline" size="sm" disabled={pages.length === 0} onClick={() => setPages(pages.slice(0, -1))}>Trang trước</Button>
              <span className="text-sm text-slate-600">Trang {pages.length + 1}</span>
              <Button variant="outline" size="sm" disabled={!next} onClick={() => next && setPages([...pages, next])}>Trang sau</Button>
            </div>
          )}
        </div>
      )}

      {selected && details && (
        <Dialog open onClose={() => setSelected(undefined)} title="Thông tin chi tiết" size="lg">
          {details(selected)}
        </Dialog>
      )}
      {action && (
        <Dialog
          open
          onClose={() => { if (!saving) setAction(undefined); }}
          title={action.label}
          footer={<>
            <Button variant="outline" disabled={saving} onClick={() => setAction(undefined)}>Hủy</Button>
            <Button loading={saving} onClick={() => void execute()}>Xác nhận</Button>
          </>}
        >
          <p className="text-sm text-slate-700">{action.description}</p>
          {failure && <p className="mt-3 text-sm text-red-700" role="alert">{failure}</p>}
        </Dialog>
      )}
    </div>
  );
}
