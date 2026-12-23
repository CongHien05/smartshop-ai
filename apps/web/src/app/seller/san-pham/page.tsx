'use client';

import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { requestBusiness } from '@/lib/api/commerce';
import { displayCatalogLabel } from '../../../../../shared/defense-catalog';

import { formatVND, productStatusLabel } from '@/lib/utils';
import { Button, Badge, Dialog, Input, Select, Textarea } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import type { SellerProduct, Category, Page, UploadGrant } from '@/lib/types';

type ProductStatus = 'draft' | 'active' | 'hidden';

type ProductForm = {
  name: string;
  category_id: string;
  price_amount: string;
  description: string;
  status: ProductStatus;
  stock_quantity: string;
};

const STATUS_TABS: { key: 'all' | ProductStatus; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'draft', label: 'Nháp' },
  { key: 'active', label: 'Đang bán' },
  { key: 'hidden', label: 'Đã ẩn' },
];

function statusBadge(status: string) {
  if (status === 'active') return <Badge variant="success">{productStatusLabel(status)}</Badge>;
  if (status === 'draft') return <Badge variant="default">{productStatusLabel(status)}</Badge>;
  if (status === 'hidden') return <Badge variant="warning">{productStatusLabel(status)}</Badge>;
  return <Badge>{productStatusLabel(status)}</Badge>;
}

const EMPTY_FORM: ProductForm = {
  name: '',
  category_id: '',
  price_amount: '',
  description: '',
  status: 'draft',
  stock_quantity: '',
};

export default function SellerProductsPage() {
  const initial = useBusinessQuery<Page<SellerProduct>>('/seller/products');
  const categories = useBusinessQuery<Page<Category>>('/categories?limit=50');
  const [updated, setProducts] = useState<SellerProduct[]>();
  const products = updated ?? initial.data?.items ?? [];
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const { addToast: showToast } = useToast();

  const filtered = statusFilter === 'all' ? products : products.filter((p) => p.status === statusFilter);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (p: SellerProduct) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      category_id: p.category_id,
      price_amount: p.price_amount,
      description: p.description ?? '',
      status: p.status as ProductStatus,
      stock_quantity: String(p.stock_quantity),
    });
    setDialogOpen(true);
  };

  async function addImage(file: File) {
    const selected = products.find(product => product.id === editingId);
    const origin = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!selected || !origin || !key || saving) return;
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size < 1 || file.size > 5_000_000) {
      showToast('Chọn JPEG hoặc PNG tối đa 5 MB.', 'error');
      return;
    }
    setSaving(true);
    try {
      const grant = await requestBusiness<UploadGrant & { image_token: string }>('/seller/products/' + encodeURIComponent(selected.id) + '/image-upload-session', {
        method: 'POST', body: { content_type: file.type, size_bytes: file.size },
      });
      const configured = new URL(origin);
      const url = new URL(grant.upload_url);
      const prefix = '/storage/v1/object/upload/sign/smartshop-media/';
      const path = decodeURIComponent(url.pathname.slice(prefix.length));
      if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(configured.origin) || !key.startsWith('sb_publishable_') ||
          url.origin !== configured.origin || url.username || url.password || !url.pathname.startsWith(prefix) ||
          !path.startsWith('shops/' + selected.shop_id + '/products/' + selected.id + '/') ||
          path.split('/').length !== 5 || !grant.image_token || !grant.upload_token || !(Date.parse(grant.expires_at) > Date.now())) {
        throw new Error('Phiên tải ảnh không hợp lệ.');
      }
      const storage = createClient(configured.origin, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }).storage;
      const uploaded = await storage.from('smartshop-media').uploadToSignedUrl(path, grant.upload_token, file, { contentType: file.type, upsert: false });
      if (uploaded.error) throw new Error('Tải ảnh thất bại.');
      const position = selected.images.length ? Math.max(...selected.images.map(image => image.position)) + 1 : 0;
      const saved = await requestBusiness<SellerProduct>('/seller/products/' + encodeURIComponent(selected.id), {
        method: 'PATCH', body: { images: [...selected.images.map(image => ({ image_id: image.id, position: image.position })), { image_token: grant.image_token, position }] },
      });
      setProducts(products.map(product => product.id === saved.id ? saved : product));
      showToast('Đã lưu ảnh sản phẩm.', 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Không thể lưu ảnh.', 'error');
    } finally { setSaving(false); }
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.category_id || !/^\d+$/.test(form.price_amount) || (editingId && !/^\d+$/.test(form.stock_quantity))) {
      showToast('Vui lòng kiểm tra tên, danh mục, giá và tồn kho.', 'error');
      return;
    }
    setSaving(true);
    try {
      const body = { name: form.name.trim(), category_id: form.category_id, price_amount: form.price_amount, description: form.description || null };
      const existing = products.find(p => p.id === editingId);
      if (editingId && !existing) throw new Error('Sản phẩm không có trong danh sách.');
      const saved = await requestBusiness<SellerProduct>(existing ? '/seller/products/' + encodeURIComponent(existing.id) : '/seller/products', {
        method: existing ? 'PATCH' : 'POST',
        body: existing ? { ...body, status: form.status, stock_quantity: Number(form.stock_quantity), expected_stock_quantity: existing.stock_quantity } : body,
      });
      setProducts(existing ? products.map(p => p.id === saved.id ? saved : p) : [saved, ...products]);
      showToast(existing ? 'Đã cập nhật sản phẩm.' : 'Đã tạo sản phẩm nháp.', 'success');
      setDialogOpen(false);
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Không thể lưu sản phẩm.', 'error');
    } finally { setSaving(false); }
  };

  if (initial.loading || initial.error) return <p className="p-6" role="status">{initial.error ?? 'Đang tải…'}</p>;
  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Sản phẩm</h1>
          <p className="text-sm text-[var(--color-muted)] mt-1">{products.length} sản phẩm</p>
        </div>
        <Button onClick={openAdd}>
          <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Thêm sản phẩm
        </Button>
      </div>

      {/* Status tabs */}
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
                <th className="px-6 py-3 text-left">Tên sản phẩm</th>
                <th className="px-6 py-3 text-left">Giá bán</th>
                <th className="px-6 py-3 text-left">Trạng thái</th>
                <th className="px-6 py-3 text-right">Tồn kho</th>
                <th className="px-6 py-3 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-[var(--color-muted)]">
                    Không có sản phẩm nào.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-medium text-[var(--color-text)] line-clamp-1">{p.name}</p>
                    </td>
                    <td className="px-6 py-4 font-semibold text-indigo-600">
                      {formatVND(p.price_amount)}
                    </td>
                    <td className="px-6 py-4">{statusBadge(p.status)}</td>
                    <td className="px-6 py-4 text-right text-[var(--color-text)]">
                      {p.stock_quantity.toLocaleString('vi-VN')}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(p)}>
                        Sửa
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingId ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'}
      >
        {editingId && <label className="block text-sm mb-3">Thêm ảnh JPEG hoặc PNG
          <input type="file" accept="image/jpeg,image/png" className="block" disabled={saving}
            onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void addImage(file); }} />
        </label>}
        <div className="flex flex-col gap-4">
          <div>
            <label className="block text-sm font-medium text-[var(--color-text)] mb-1">
              Tên sản phẩm <span className="text-red-500">*</span>
            </label>
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Nhập tên sản phẩm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--color-text)] mb-1">Danh mục</label>
            <Select
              value={form.category_id}
              onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
            >
              <option value="">Chọn danh mục</option>
              {(categories.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>{displayCatalogLabel(c.name)}</option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[var(--color-text)] mb-1">Giá bán (VND)</label>
              <Input
                type="number"
                value={form.price_amount}
                onChange={(e) => setForm((f) => ({ ...f, price_amount: e.target.value }))}
                placeholder="0"
                min={0}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--color-text)] mb-1">Tồn kho</label>
              <Input
                type="number"
                value={form.stock_quantity}
                onChange={(e) => setForm((f) => ({ ...f, stock_quantity: e.target.value }))}
                placeholder="0"
                min={0}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--color-text)] mb-1">Trạng thái</label>
            <Select
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ProductStatus }))}
            >
              <option value="draft">Nháp</option>
              <option value="active">Đang bán</option>
              <option value="hidden">Đã ẩn</option>
            </Select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--color-text)] mb-1">Mô tả</label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Mô tả sản phẩm..."
              rows={3}
            />
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Hủy
            </Button>
            <Button onClick={handleSave} loading={saving}>
              {editingId ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
