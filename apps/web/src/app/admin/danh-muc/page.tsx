'use client';

import { useRef, useState } from 'react';
import { webApi } from '@/lib/api/client';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { displayCatalogLabel } from '../../../../../shared/defense-catalog';

type Category = { id: string; name: string; slug: string };
type CategoryPage = { items: Category[]; next_cursor: string | null };

function categorySlug(name: string) {
  return name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default function AdminCategoriesPage() {
  const [cursor, setCursor] = useState<string | null>(null);
  const categories = useBusinessQuery<CategoryPage>('/categories?limit=20' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const slug = categorySlug(name);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !name.trim() || !slug || slug.length > 100) return;
    lock.current = true;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const result = await webApi.request<Category>('/admin/categories', { method: 'POST', body: { name: name.trim(), slug } });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setName('');
      setMessage(`Đã tạo danh mục ${result.data.name}.`);
      setCursor(null);
      categories.refresh();
    } catch {
      setError('Không thể tạo danh mục. Vui lòng thử lại.');
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Quản lý danh mục</h1>
      <form onSubmit={submit} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
        <h2 className="font-semibold text-slate-900">Thêm danh mục mới</h2>
        <label htmlFor="category-name" className="block text-sm font-medium text-slate-700">Tên danh mục</label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input id="category-name" value={name} onChange={event => setName(event.target.value)} maxLength={100} required disabled={saving}
            placeholder="Ví dụ: Đồ chơi" className="flex-1 border border-slate-300 rounded-xl px-4 py-2 text-sm" />
          <button type="submit" disabled={saving || !slug || slug.length > 100} className="rounded-xl px-5 py-2 bg-purple-600 text-white font-semibold text-sm disabled:opacity-50">
            {saving ? 'Đang lưu...' : 'Tạo danh mục'}
          </button>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
      </form>
      <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-5 flex justify-between items-center gap-3">
          <h2 className="font-semibold text-slate-900">Danh mục đang hoạt động</h2>
          <button type="button" onClick={categories.refresh} className="text-sm font-medium text-purple-700">Làm mới</button>
        </div>
        {categories.loading && <p className="p-5 text-sm text-slate-500">Đang tải danh mục…</p>}
        {categories.error && <p role="alert" className="p-5 text-sm text-red-700">{categories.error}</p>}
        {categories.data && (categories.data.items.length ? (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {categories.data.items.map(category => (
              <li key={category.id} className="px-5 py-3 flex justify-between gap-3 text-sm">
                <span className="font-medium text-slate-800">{displayCatalogLabel(category.name)}</span>
                <span className="text-emerald-700">Đang hoạt động</span>
              </li>
            ))}
          </ul>
        ) : <p className="p-5 text-sm text-slate-500">Chưa có danh mục.</p>)}
        <div className="flex gap-4 px-5 py-3 text-sm text-purple-700">
          {cursor && <button onClick={() => setCursor(null)}>Trang đầu</button>}
          {categories.data?.next_cursor && <button onClick={() => setCursor(categories.data?.next_cursor ?? null)}>Trang tiếp theo</button>}
        </div>
      </section>
    </div>
  );
}
