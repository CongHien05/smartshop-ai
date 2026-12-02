'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_CATEGORIES } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import { planShoppingMission } from '@/lib/intent-pilot';
import {
  REQUIREMENT_OPTIONS,
  setComparisonProductIds,
} from '@/lib/recommendation-demo-engine';
import { formatTimestampMmSs } from '@/lib/v3-fixtures';
import { useToast } from '@/components/ui/Toast';

const PRESET_MISSIONS = [
  'Tôi có 2 triệu đồng, muốn mua tai nghe, webcam và đèn phục vụ học online.',
  'Tôi có 1 triệu đồng, cần tai nghe, đèn bàn và loa phục vụ học tập.',
  'Ngân sách 900k cho set chạy bộ: giày thể thao và quần jogger.',
];

export default function IntentPilotPage() {
  const router = useRouter();
  const { addToast } = useToast();

  const [missionText, setMissionText] = useState(PRESET_MISSIONS[0]);
  const [budgetOverride, setBudgetOverride] = useState<string>('');
  const [requiredCats, setRequiredCats] = useState<string[]>([]);
  const [mustHave, setMustHave] = useState<string[]>(['work_study']);
  const [optionalReqs, setOptionalReqs] = useState<string[]>(['lightweight']);

  const plan = useMemo(() => {
    const budgetNum = Number(budgetOverride.replace(/[^\d]/g, ''));
    return planShoppingMission({
      missionText,
      budgetVnd: budgetNum > 0 ? budgetNum : null,
      requiredCategoryIds: requiredCats,
      mustHaveRequirements: mustHave,
      optionalRequirements: optionalReqs,
    });
  }, [missionText, budgetOverride, requiredCats, mustHave, optionalReqs]);

  const toggle = (list: string[], setList: (v: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSendToCompare = () => {
    const ids = plan.selectedItems.map((i) => i.product.id).slice(0, 4);
    if (ids.length < 2) {
      addToast('Cần ít nhất 2 sản phẩm trong kế hoạch để mở So sánh.', 'warning');
      return;
    }
    setComparisonProductIds(ids);
    router.push('/so-sanh');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-8 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              IntentPilot — Mission-Driven Shopping
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              Trợ lý Lập Kế hoạch Mua sắm theo Mục tiêu
            </h1>
            <p className="text-sm text-slate-500 mt-1 max-w-2xl">
              Mô tả nhiệm vụ mua sắm của bạn. IntentPilot đối chiếu trực tiếp với Catalog hiện có, bằng chứng TrustLens và quy tắc 1 Seller / 1 Checkout (không tự động thanh toán).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/so-sanh"
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Mở So sánh
            </Link>
            <Link
              href="/ngan-sach"
              className="px-3.5 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              Budget Guardian
            </Link>
          </div>
        </div>

        {/* Mission Input Card */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div>
            <label htmlFor="mission-input" className="block text-sm font-bold text-slate-900 mb-2">
              Nhiệm vụ mua sắm của bạn
            </label>
            <textarea
              id="mission-input"
              rows={2}
              value={missionText}
              onChange={(e) => setMissionText(e.target.value)}
              placeholder="Ví dụ: Tôi có 2 triệu đồng, muốn mua tai nghe, webcam và đèn phục vụ học online."
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-900 focus:border-indigo-500 outline-none"
            />
            <div className="flex flex-wrap gap-2 mt-2.5">
              {PRESET_MISSIONS.map((m, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setMissionText(m)}
                  className="px-3 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-[11px] font-medium text-slate-700 transition"
                >
                  Mẫu {idx + 1}: {m.slice(0, 48)}…
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="mission-budget" className="block text-xs font-bold text-slate-700 mb-1.5">
                Ngân sách tối đa (để trống nếu lấy từ câu trên)
              </label>
              <input
                id="mission-budget"
                type="number"
                value={budgetOverride}
                onChange={(e) => setBudgetOverride(e.target.value)}
                placeholder={
                  plan.parsedBudgetVnd
                    ? `Đang nhận diện: ${plan.parsedBudgetVnd.toLocaleString('vi-VN')} ₫`
                    : 'Ví dụ: 2000000'
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-indigo-500 outline-none"
              />
            </div>

            <div>
              <p className="text-xs font-bold text-slate-700 mb-1.5">Danh mục yêu cầu</p>
              <div className="flex flex-wrap gap-1.5">
                {MOCK_CATEGORIES.map((cat) => {
                  const active = requiredCats.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggle(requiredCats, setRequiredCats, cat.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-700 mb-1.5">Thuộc tính bắt buộc / ưu tiên</p>
              <div className="flex flex-wrap gap-1.5">
                {REQUIREMENT_OPTIONS.map((opt) => {
                  const active = mustHave.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggle(mustHave, setMustHave, opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                        active
                          ? 'bg-violet-600 text-white border-violet-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Unfulfilled / Missing-Data Warnings */}
        {plan.unfulfilledNeeds.length > 0 && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-2">
            <p className="text-xs font-bold uppercase text-amber-900">
              Cảnh báo thiếu dữ liệu / mặt hàng trong Catalog
            </p>
            <ul className="text-xs text-amber-900 space-y-1 list-disc pl-4">
              {plan.unfulfilledNeeds.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Mission Summary & Trade-offs */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <p className="text-xs font-bold uppercase text-slate-500">Tổng dự kiến (Demo)</p>
            <p className="text-2xl font-black text-indigo-600">
              {formatVND(String(plan.totalEstimatedVnd))}
            </p>
            {plan.parsedBudgetVnd !== null && (
              <p
                className={`text-xs font-semibold ${
                  plan.withinBudget ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {plan.withinBudget
                  ? `✓ Nằm trong ngân sách ${formatVND(String(plan.parsedBudgetVnd))}`
                  : `⚠ Vượt ngân sách ${formatVND(String(plan.totalEstimatedVnd - plan.parsedBudgetVnd))}`}
              </p>
            )}
            {plan.selectedItems.length >= 2 && (
              <button
                type="button"
                onClick={handleSendToCompare}
                className="mt-2 w-full py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition"
              >
                So sánh các sản phẩm này →
              </button>
            )}
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <p className="text-xs font-bold uppercase text-indigo-600">
              Phân tích đánh đổi (Trade-offs) & Quy tắc Seller
            </p>
            <ul className="text-xs text-slate-700 space-y-1.5 list-disc pl-4">
              {plan.tradeOffs.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* Grounded Product Plan */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Phương án đề xuất từ Catalog thực ({plan.selectedItems.length} sản phẩm)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {plan.selectedItems.map((item) => (
              <div
                key={item.product.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{item.categoryName}</span>
                    <span className="font-medium text-slate-700">{item.shopName}</span>
                  </div>
                  <Link
                    href={`/san-pham/${item.product.id}`}
                    className="block text-base font-bold text-slate-900 hover:text-indigo-600"
                  >
                    {item.product.name}
                  </Link>
                  <p className="text-lg font-black text-indigo-600">
                    {formatVND(item.product.price_amount)}
                  </p>

                  {item.missingDataWarnings.length > 0 && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5">
                      Lưu ý thiếu dữ liệu: {item.missingDataWarnings.join(', ')}.
                    </p>
                  )}

                  {item.trustLensClaims.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Video bằng chứng TrustLens
                      </p>
                      {item.trustLensClaims.slice(0, 2).map((c) => (
                        <Link
                          key={c.id}
                          href={`/video/${c.videoId}?t=${c.timestampSeconds}`}
                          className="block text-[11px] p-2 rounded-lg bg-indigo-50/70 hover:bg-indigo-100 text-indigo-800 transition"
                        >
                          <span className="font-mono font-bold mr-1">
                            {formatTimestampMmSs(c.timestampSeconds)}
                          </span>
                          {c.claimText}
                        </Link>
                      ))}
                    </div>
                  )}

                  {item.alternativeProduct && (
                    <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                      <span className="font-semibold">Thay thế giá thấp hơn: </span>
                      <Link
                        href={`/san-pham/${item.alternativeProduct.id}`}
                        className="text-indigo-600 font-semibold hover:underline"
                      >
                        {item.alternativeProduct.name} ({formatVND(item.alternativeProduct.price_amount)})
                      </Link>
                    </div>
                  )}
                </div>

                <Link
                  href={`/san-pham/${item.product.id}`}
                  className="w-full py-2 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold text-center transition"
                >
                  Xem chi tiết sản phẩm
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Seller-scoped Checkout Groups */}
        {plan.sellerGroups.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Nhóm đơn Checkout theo từng Seller ({plan.sellerGroups.length} Seller)
            </h2>
            <p className="text-xs text-slate-500">
              Hệ thống không tự động mua hay thanh toán. Nếu đặt mua toàn bộ kế hoạch, bạn sẽ tạo đơn riêng cho từng Seller bên dưới.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {plan.sellerGroups.map((g) => (
                <div key={g.shopId} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-bold text-slate-900">{g.shopName}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {g.products.map((p) => p.name).join(', ')}
                  </p>
                  <p className="text-sm font-black text-indigo-600 mt-2">
                    Tạm tính: {formatVND(String(g.subtotalVnd))}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
