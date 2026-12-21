"use client";

import React, { useState } from 'react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { requestBusiness } from '@/lib/api/commerce';

import { Input, Button, Dialog } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import type { Address, Page } from '@/lib/types';

export default function AddressPage() {
  const { success, error } = useToast();
  const initial = useBusinessQuery<Page<Address>>('/addresses');
  const [changed, setAddresses] = useState<Address[]>();
  const addresses = changed ?? initial.data?.items ?? [];
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Address | null>(null);
  const [form, setForm] = useState({ recipient_name: '', recipient_phone: '', address_text: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  function openAdd() { setEditing(null); setForm({ recipient_name: '', recipient_phone: '', address_text: '' }); setErrors({}); setDialogOpen(true); }
  function openEdit(addr: Address) { setEditing(addr); setForm({ recipient_name: addr.recipient_name, recipient_phone: addr.recipient_phone, address_text: addr.address_text }); setErrors({}); setDialogOpen(true); }

  function validate() {
    const e: Record<string, string> = {};
    if (!form.recipient_name.trim()) e.recipient_name = 'Vui lòng nhập tên người nhận.';
    if (!form.recipient_phone.trim()) e.recipient_phone = 'Vui lòng nhập số điện thoại.';
    else if (!/^[0-9]{9,11}$/.test(form.recipient_phone.trim())) e.recipient_phone = 'Số điện thoại không hợp lệ.';
    if (!form.address_text.trim()) e.address_text = 'Vui lòng nhập địa chỉ.';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true);
    try {
      const saved = await requestBusiness<Address>(editing ? '/addresses/' + encodeURIComponent(editing.id) : '/addresses', {
        method: editing ? 'PATCH' : 'POST', body: form,
      });
      setAddresses(editing ? addresses.map(a => a.id === saved.id ? saved : a) : [...addresses, saved]);
      success('Đã lưu địa chỉ.');
      setDialogOpen(false);
    } catch (cause) {
      error(cause instanceof Error ? cause.message : 'Không thể lưu địa chỉ.');
    } finally { setSaving(false); }
  }

  const setField = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [key]: e.target.value }));

  if (initial.loading || initial.error) return <p className="p-6" role="status">{initial.error ?? 'Đang tải…'}</p>;
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-2xl w-full px-4 py-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-black text-slate-900">Địa chỉ giao hàng</h1>
          <Button size="sm" onClick={openAdd} leftIcon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>}>Thêm địa chỉ</Button>
        </div>

        {addresses.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-100 py-16 text-center">
            <svg className="mx-auto w-12 h-12 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
            <p className="mt-4 font-semibold text-slate-700">Chưa có địa chỉ nào</p>
            <p className="mt-2 text-sm text-slate-500">Thêm địa chỉ giao hàng để tiến hành đặt hàng.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {addresses.map(addr => (
              <div key={addr.id} className="rounded-2xl border border-slate-100 bg-white p-5 flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="mt-0.5 w-9 h-9 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0">
                    <svg className="w-4 h-4 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /></svg>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{addr.recipient_name}</p>
                    <p className="text-sm text-slate-500 mt-0.5">{addr.recipient_phone}</p>
                    <p className="text-sm text-slate-700 mt-1 leading-5">{addr.address_text}</p>
                  </div>
                </div>
                <button onClick={() => openEdit(addr)} className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition" aria-label="Chỉnh sửa địa chỉ">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                </button>
              </div>
            ))}
          </div>
        )}

        <Dialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          title={editing ? 'Chỉnh sửa địa chỉ' : 'Thêm địa chỉ mới'}
          footer={<><Button variant="ghost" size="sm" onClick={() => setDialogOpen(false)}>Hủy</Button><Button size="sm" loading={saving} onClick={handleSave}>Lưu địa chỉ</Button></>}
        >
          <div className="space-y-4">
            <Input label="Tên người nhận" value={form.recipient_name} onChange={setField('recipient_name')} placeholder="Nguyễn Văn A" error={errors.recipient_name} required />
            <Input label="Số điện thoại" type="tel" value={form.recipient_phone} onChange={setField('recipient_phone')} placeholder="0901234567" error={errors.recipient_phone} required />
            <Input label="Địa chỉ" value={form.address_text} onChange={setField('address_text')} placeholder="123 Đường ABC, Phường XYZ, Quận 1, TP.HCM" error={errors.address_text} required />
          </div>
        </Dialog>
      </main>
      <Footer />
    </div>
  );
}
