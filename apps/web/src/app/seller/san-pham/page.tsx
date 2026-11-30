'use client';

import { useState } from 'react';
import { MOCK_SELLER_PRODUCTS, MOCK_CATEGORIES } from '@/lib/mocks';
import { formatVND, productStatusLabel } from '@/lib/utils';
import { Button, Badge, Dialog, Input, Select, Textarea } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import type { SellerProduct } from '@/lib/types';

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
  const [products, setProducts] = useState<SellerProduct[]>(MOCK_SELLER_PRODUCTS);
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

  const handleSave = async () => {
    if (!form.name.trim()) {
      showToast('Vui lòng nhập tên sản phẩm.', 'error');
      return;
    }
    setSaving(true);
    await new Promise((r) => setTimeout(r, 600));

    if (editingId) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === editingId
            ? {
                ...p,
                name: form.name,
                category_id: form.category_id,
                price_amount: form.price_amount || p.price_amount,
                description: form.description,
                status: form.status,
                stock_quantity: parseInt(form.stock_quantity) || p.stock_quantity,
              }
            : p
        )
      );
      showToast('Đã cập nhật sản phẩm.', 'success');
    } else {
      const newProduct: SellerProduct = {
        id: crypto.randomUUID(),
        shop_id: 'shop-01',
        name: form.name,
        category_id: form.category_id || MOCK_CATEGORIES[0].id,
        price_amount: form.price_amount || '0',
        thumbnail_url: null,
        in_stock: (parseInt(form.stock_quantity) || 0) > 0,
        description: form.description,
        status: form.status,
        stock_quantity: parseInt(form.stock_quantity) || 0,
        moderation_hidden: false,
        attributes: {},
        images: [],
      };
      setProducts((prev) => [newProduct, ...prev]);
      showToast('Đã thêm sản phẩm mới.', 'success');
    }

    setSaving(false);
    setDialogOpen(false);
  };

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
              {MOCK_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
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
