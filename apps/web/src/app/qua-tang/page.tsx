'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ProductPhoto from '@/components/noel/ProductPhoto';
import { formatVND } from '@/lib/utils';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import { useToast } from '@/components/ui/Toast';
import {
  GIFT_BUDGET_PRESETS,
  GIFT_INTERESTS,
  GIFT_RECIPIENTS,
  drawSurpriseGift,
  findGiftRecommendations,
  suggestGiftBox,
  validateBudgetVndInput,
  type GiftInterestId,
  type GiftRecipientId,
  type GiftRecommendationItem,
} from '@/lib/noel/gift-engine';
import { buildGiftComparisonEntries } from '@/lib/noel/gift-batch-add';

export default function GiftFinderPage() {
  const router = useRouter();
  const { compareIds, toggleCompareId, setCompareIds } = useWebCommerce();
  const { info, warning } = useToast();
  const {
    isDemoMode,
    activeGiftCatalog,
    isNoel,
    effectiveReducedMotion,
    isWishlisted,
    toggleWishlist,
    setGiftBoxFromFinder,
    addProductToGiftBox,
  } = useWebNoel();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [recipient, setRecipient] = useState<GiftRecipientId>('friends');
  const [interests, setInterests] = useState<GiftInterestId[]>(['music']);
  const [budgetPreset, setBudgetPreset] = useState<number | null>(800_000);
  const [customBudgetRaw, setCustomBudgetRaw] = useState('');
  const [budgetError, setBudgetError] = useState<string | null>(null);

  // Surprise Gift state (strictly post-click)
  const [surpriseSeenIds, setSurpriseSeenIds] = useState<string[]>([]);
  const [surpriseItem, setSurpriseItem] = useState<GiftRecommendationItem | null>(null);
  const [surpriseExhausted, setSurpriseExhausted] = useState(false);

  // Editable AI follow-up composer (never auto-sends private data)
  const [showAiComposer, setShowAiComposer] = useState(false);
  const [aiPromptText, setAiPromptText] = useState('');

  const effectiveBudget = useMemo(() => {
    if (customBudgetRaw.trim() !== '') {
      const check = validateBudgetVndInput(customBudgetRaw);
      return check.valid ? check.value : budgetPreset;
    }
    return budgetPreset;
  }, [customBudgetRaw, budgetPreset]);

  const finderResult = useMemo(
    () =>
      findGiftRecommendations({
        products: activeGiftCatalog,
        interests,
        budgetVnd: effectiveBudget,
        limit: 3,
      }),
    [activeGiftCatalog, interests, effectiveBudget]
  );

  const boxSuggestion = useMemo(
    () =>
      suggestGiftBox({
        products: activeGiftCatalog,
        interests,
        budgetVnd: effectiveBudget,
      }),
    [activeGiftCatalog, interests, effectiveBudget]
  );

  const compareEntries = useMemo(() => {
    const selected = compareIds
      .map((id) => activeGiftCatalog.find((p) => p.id === id))
      .filter((p): p is (typeof activeGiftCatalog)[number] => Boolean(p))
      .slice(0, 3);
    if (selected.length >= 2) {
      return buildGiftComparisonEntries({
        products: selected,
        interests,
        budgetVnd: effectiveBudget,
      });
    }
    return buildGiftComparisonEntries({
      products: finderResult.items.map((i) => i.product),
      interests,
      budgetVnd: effectiveBudget,
    });
  }, [activeGiftCatalog, compareIds, effectiveBudget, finderResult.items, interests]);

  function handleToggleCompare(productId: string, name: string) {
    const res = toggleCompareId(productId);
    if (res.limitReached) {
      warning('Tối đa 4 sản phẩm trong danh sách So sánh.');
    } else {
      info(res.added ? `Đã thêm "${name}" vào So sánh.` : `Đã bỏ "${name}" khỏi So sánh.`);
    }
  }

  function handleOpenFullCompare() {
    const ids = compareEntries.map((e) => e.product.id).slice(0, 3);
    if (ids.length >= 2) {
      setCompareIds(ids);
    }
    router.push('/so-sanh');
  }

  function toggleInterest(id: GiftInterestId) {
    setInterests((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  }

  function handleBudgetInput(val: string) {
    setCustomBudgetRaw(val);
    const check = validateBudgetVndInput(val);
    setBudgetError(check.valid ? null : check.error);
  }

  function handleGoResults() {
    if (customBudgetRaw.trim() !== '') {
      const check = validateBudgetVndInput(customBudgetRaw);
      if (!check.valid) {
        setBudgetError(check.error);
        return;
      }
    }
    setBudgetError(null);
    setSurpriseItem(null);
    setSurpriseSeenIds([]);
    setSurpriseExhausted(false);
    setStep(4);
  }

  function handleDrawSurprise() {
    const res = drawSurpriseGift({
      candidates: finderResult.eligiblePool,
      seenIds: surpriseSeenIds,
      randomFloat: Math.random(),
    });
    if (!res.item) {
      setSurpriseExhausted(true);
      return;
    }
    setSurpriseItem(res.item);
    setSurpriseSeenIds(res.nextSeenIds);
    setSurpriseExhausted(res.exhausted);
  }

  function handleResetSurprise() {
    setSurpriseSeenIds([]);
    setSurpriseExhausted(false);
    const res = drawSurpriseGift({
      candidates: finderResult.eligiblePool,
      seenIds: [],
      randomFloat: Math.random(),
    });
    if (res.item) {
      setSurpriseItem(res.item);
      setSurpriseSeenIds(res.nextSeenIds);
      setSurpriseExhausted(res.exhausted);
    }
  }

  function handleOpenGiftBox() {
    if (boxSuggestion.productIds.length > 0) {
      setGiftBoxFromFinder({
        title: boxSuggestion.title,
        recipient,
        interests,
        budgetVnd: effectiveBudget,
        productIds: boxSuggestion.productIds,
      });
    }
    router.push('/qua-tang/hop-qua');
  }

  function handlePrepareAiPrompt() {
    const interestNames = interests
      .map((id) => GIFT_INTERESTS.find((o) => o.id === id)?.label)
      .filter(Boolean)
      .join(', ');
    const budgetPart =
      effectiveBudget !== null ? `dưới ${formatVND(effectiveBudget)}` : 'mọi mức ngân sách';
    setAiPromptText(`Gợi ý quà tặng nhóm ${interestNames} ${budgetPart} đang còn hàng`);
    setShowAiComposer(true);
  }

  function handleSendToAi() {
    const clean = aiPromptText.trim();
    if (!clean) return;
    router.push(`/ai?q=${encodeURIComponent(clean)}`);
  }

  const recipientLabel = GIFT_RECIPIENTS.find((r) => r.id === recipient)?.label ?? 'Bạn bè';
  const interestLabels = interests
    .map((id) => GIFT_INTERESTS.find((o) => o.id === id)?.label)
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--color-primary)]">
              {isNoel ? '✦ GIÁNG SINH · GỢI Ý QUÀ TẶNG' : 'GỢI Ý QUÀ TẶNG'}
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-normal text-[var(--color-text)]">
              Tìm quà đúng gu, đúng ngân sách
            </h1>
          </div>
          <Link
            href="/qua-tang/hop-qua"
            className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-primary)]/40 transition"
          >
            Xem hộp quà hiện tại →
          </Link>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 mb-6" role="tablist" aria-label="Các bước chọn quà">
          {[
            { num: 1 as const, label: '1. Tặng ai?' },
            { num: 2 as const, label: '2. Sở thích' },
            { num: 3 as const, label: '3. Ngân sách' },
            { num: 4 as const, label: '4. Gợi ý' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < 4) setStep(s.num);
                else handleGoResults();
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                step === s.num
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* STEP 1: Recipient */}
        {step === 1 && (
          <section className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 shadow-xs">
            <h2 className="font-display text-2xl font-normal text-[var(--color-text)]">
              Bạn muốn tặng món quà này cho ai?
            </h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Thông tin này chỉ dùng để cá nhân hóa gợi ý quà và mẫu lời chúc trong phiên hiện tại.
            </p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {GIFT_RECIPIENTS.map((opt) => {
                const active = recipient === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRecipient(opt.id)}
                    aria-pressed={active}
                    className={`rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white shadow-sm'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] hover:border-[var(--color-primary)]/40'
                    }`}
                  >
                    <p className="text-base font-bold">{opt.label}</p>
                    <p
                      className={`mt-1 text-xs ${
                        active ? 'text-white/80' : 'text-[var(--color-muted)]'
                      }`}
                    >
                      {opt.shortTag}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-7 flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-full bg-[var(--color-primary)] px-6 py-3 text-sm font-semibold text-white hover:opacity-95 transition"
              >
                Tiếp tục chọn sở thích →
              </button>
            </div>
          </section>
        )}

        {/* STEP 2: Interests */}
        {step === 2 && (
          <section className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 shadow-xs">
            <h2 className="font-display text-2xl font-normal text-[var(--color-text)]">
              Người ấy thích gì?
            </h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Có thể chọn một hoặc nhiều nhóm sở thích để lọc đúng sản phẩm còn hàng.
            </p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {GIFT_INTERESTS.map((opt) => {
                const active = interests.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleInterest(opt.id)}
                    aria-pressed={active}
                    className={`rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white shadow-sm'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] hover:border-[var(--color-primary)]/40'
                    }`}
                  >
                    <p className="text-sm font-bold">{opt.label}</p>
                    <p
                      className={`mt-1 text-xs ${
                        active ? 'text-white/80' : 'text-[var(--color-muted)]'
                      }`}
                    >
                      {opt.boxTitle}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-7 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-full border border-[var(--color-border)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text)]"
              >
                ← Quay lại
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="rounded-full bg-[var(--color-primary)] px-6 py-3 text-sm font-semibold text-white hover:opacity-95 transition"
              >
                Tiếp tục chọn ngân sách →
              </button>
            </div>
          </section>
        )}

        {/* STEP 3: Budget */}
        {step === 3 && (
          <section className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 shadow-xs">
            <h2 className="font-display text-2xl font-normal text-[var(--color-text)]">
              Ngân sách dự kiến?
            </h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Chọn mốc có sẵn hoặc nhập số nguyên dương VND theo nhu cầu của bạn.
            </p>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {GIFT_BUDGET_PRESETS.map((preset) => {
                const active = customBudgetRaw.trim() === '' && budgetPreset === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setCustomBudgetRaw('');
                      setBudgetError(null);
                      setBudgetPreset(preset.value);
                    }}
                    aria-pressed={active}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                      active
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] hover:border-[var(--color-primary)]/40'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 max-w-sm">
              <label htmlFor="custom-budget" className="block text-xs font-semibold text-[var(--color-muted)] mb-1.5">
                Hoặc nhập ngân sách tự chọn (VND)
              </label>
              <input
                id="custom-budget"
                type="text"
                inputMode="numeric"
                value={customBudgetRaw}
                onChange={(e) => handleBudgetInput(e.target.value)}
                placeholder="Ví dụ: 800000"
                className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
              />
              {budgetError && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
                  {budgetError}
                </p>
              )}
            </div>

            <div className="mt-7 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-full border border-[var(--color-border)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text)]"
              >
                ← Quay lại
              </button>
              <button
                type="button"
                onClick={handleGoResults}
                className="rounded-full bg-[var(--color-primary)] px-6 py-3 text-sm font-semibold text-white hover:opacity-95 transition"
              >
                Xem gợi ý quà →
              </button>
            </div>
          </section>
        )}

        {/* STEP 4: Results + Optimal Gift Box + Surprise Gift + AI Handoff */}
        {step === 4 && (
          <div className="space-y-6">
            {/* Filter Summary Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-4">
              <div>
                <p className="text-xs font-semibold text-[var(--color-muted)]">
                  Tiêu chí đã chọn: <strong className="text-[var(--color-text)]">{recipientLabel}</strong> ·{' '}
                  <strong className="text-[var(--color-text)]">{interestLabels}</strong> ·{' '}
                  <strong className="text-[var(--color-primary)]">
                    {effectiveBudget !== null ? `Đến ${formatVND(effectiveBudget)}` : 'Không giới hạn'}
                  </strong>
                </p>
                <p className="mt-1 text-xs text-[var(--color-muted)]">{finderResult.scopeNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-full border border-[var(--color-border)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]"
              >
                Chọn lại tiêu chí
              </button>
            </div>

            {/* Suggested Gift Box Banner */}
            {boxSuggestion.productIds.length > 0 && (
              <div className="rounded-3xl bg-[var(--color-hero-bg)] text-[var(--color-hero-ink)] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-[var(--color-hero-gold)]">
                    ✦ ĐỀ XUẤT HỘP QUÀ TỐI ƯU
                  </p>
                  <h2 className="mt-1.5 font-display text-2xl font-normal">
                    {boxSuggestion.title} ({boxSuggestion.productIds.length} món)
                  </h2>
                  <p className="mt-1.5 text-sm text-white/85">
                    Tổng: <strong>{formatVND(boxSuggestion.totalVnd)}</strong>
                    {boxSuggestion.budgetVnd !== null && boxSuggestion.balanceVnd !== null
                      ? ` · Còn lại ${formatVND(boxSuggestion.balanceVnd)} so với ngân sách ${formatVND(boxSuggestion.budgetVnd)}`
                      : ''}
                  </p>
                  <p className="mt-1 text-xs text-white/70">{boxSuggestion.note}</p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenGiftBox}
                  className="shrink-0 rounded-full bg-[#FFF6DF] px-5 py-3 text-sm font-bold text-[#093E33] hover:bg-white transition"
                >
                  Mở hộp quà này →
                </button>
              </div>
            )}

            {/* Top 3 Matching Products */}
            {finderResult.items.length === 0 ? (
              <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
                <p className="font-semibold text-[var(--color-text)]">
                  Chưa có sản phẩm còn hàng khớp hoàn toàn sở thích và mức ngân sách này.
                </p>
                {finderResult.nearestPriceRange && (
                  <p className="mt-2 text-sm text-[var(--color-muted)]">
                    Các sản phẩm phù hợp sở thích hiện có mức giá từ{' '}
                    <strong>{formatVND(finderResult.nearestPriceRange.minVnd)}</strong> đến{' '}
                    <strong>{formatVND(finderResult.nearestPriceRange.maxVnd)}</strong>.
                  </p>
                )}
                <div className="mt-5 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-full bg-[var(--color-primary)] px-5 py-2.5 text-xs font-semibold text-white"
                  >
                    Điều chỉnh ngân sách
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInterests(['explore']);
                      setBudgetPreset(null);
                      setCustomBudgetRaw('');
                    }}
                    className="rounded-full border border-[var(--color-border)] px-5 py-2.5 text-xs font-semibold text-[var(--color-text)]"
                  >
                    Xem gợi ý mở rộng
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                {finderResult.items.map(({ product, reason }) => {
                  const saved = isWishlisted(product.id);
                  return (
                    <article
                      key={product.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs"
                    >
                      <Link href={`/san-pham/${product.id}`} className="block">
                        <ProductPhoto
                          productId={product.id}
                          productName={product.name}
                          imageUrl={product.thumbnail_url}
                          className="aspect-square w-full"
                        />
                      </Link>
                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <Link href={`/san-pham/${product.id}`}>
                            <h3 className="text-sm font-semibold text-[var(--color-text)] line-clamp-2 hover:text-[var(--color-primary)]">
                              {product.name}
                            </h3>
                          </Link>
                          <p className="mt-1 text-xs text-[var(--color-muted)]">{reason}</p>
                          <p className="mt-2.5 text-base font-bold text-[var(--color-primary)]">
                            {formatVND(product.price_amount)}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => addProductToGiftBox(product.id)}
                            className="flex-1 rounded-full bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:opacity-95 transition"
                          >
                            + Hộp quà
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleCompare(product.id, product.name)}
                            className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${
                              compareIds.includes(product.id)
                                ? 'border-[#5045AE] bg-[#EFEEFA] text-[#5045AE]'
                                : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]'
                            }`}
                          >
                            {compareIds.includes(product.id) ? '✓ So sánh' : 'So sánh'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleWishlist(product.id, product.name)}
                            aria-label={saved ? `Bỏ lưu ${product.name}` : `Lưu ${product.name}`}
                            className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${
                              saved
                                ? 'border-[var(--color-saved)]/30 bg-[var(--color-saved-bg)] text-[var(--color-saved)]'
                                : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)]'
                            }`}
                          >
                            {saved ? '♥ Đã lưu' : '♡ Lưu'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Real Mode Honest Notice */}
            {!isDemoMode && activeGiftCatalog.length === 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900">
                Chế độ Real API chưa nhận được danh mục sản phẩm thật cho tính năng chọn quà. Hệ thống không dùng dữ liệu Demo để gợi ý hay mua hàng.
              </div>
            )}

            {/* Gift Comparison Panel (up to 3 products, real catalog attributes only) */}
            {compareEntries.length >= 2 && (
              <section
                aria-labelledby="gift-compare-heading"
                className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3
                      id="gift-compare-heading"
                      className="font-display text-xl font-normal text-[var(--color-text)]"
                    >
                      So sánh nhanh ({compareEntries.length} món quà)
                    </h3>
                    <p className="text-xs text-[var(--color-muted)] mt-0.5">
                      Đối chiếu giá, thông số catalog thật, tình trạng kho và độ khớp ngân sách — không dùng chỉ số giả.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenFullCompare}
                    className="rounded-full border border-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary-light)] transition"
                  >
                    Mở bảng so sánh đầy đủ →
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {compareEntries.map((entry) => (
                    <div
                      key={entry.product.id}
                      className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 space-y-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <ProductPhoto
                          productId={entry.product.id}
                          productName={entry.product.name}
                          imageUrl={entry.product.thumbnail_url}
                          className="w-14 h-14 rounded-xl shrink-0"
                          imgClassName="p-1.5"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/san-pham/${entry.product.id}`}
                            className="text-xs font-bold text-[var(--color-text)] line-clamp-2 hover:text-[var(--color-primary)]"
                          >
                            {entry.product.name}
                          </Link>
                          <p className="text-sm font-extrabold text-[var(--color-primary)] mt-0.5">
                            {formatVND(entry.product.price_amount)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold ${
                            entry.budgetFitStatus === 'over'
                              ? 'bg-[#FBECEE] text-[#A52638]'
                              : 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
                          }`}
                        >
                          {entry.budgetFitLabel}
                        </span>
                        <span className="rounded-full bg-white border border-[var(--color-border)] px-2 py-0.5 text-[var(--color-muted)]">
                          {entry.product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                        </span>
                      </div>

                      {entry.specEntries.length > 0 && (
                        <dl className="space-y-1 text-[11px] text-[var(--color-muted)] border-t border-[var(--color-border)] pt-2">
                          {entry.specEntries.map((sp) => (
                            <div key={sp.key} className="flex justify-between gap-2">
                              <dt className="capitalize shrink-0">{sp.key}:</dt>
                              <dd className="font-medium text-[var(--color-text)] text-right truncate">
                                {sp.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}

                      <p className="text-[11px] font-medium text-[var(--color-text-secondary)] border-t border-[var(--color-border)] pt-2">
                        {entry.reason}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Surprise Gift Section (Non-repeating cycle, zero fake voucher/auto-add) */}
            <section className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-normal text-[var(--color-text)]">
                    Mở quà bất ngờ
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                    Chọn ngẫu nhiên không trùng lặp từ các sản phẩm còn hàng khớp tiêu chí của bạn.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {surpriseExhausted && finderResult.eligiblePool.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleResetSurprise}
                      className="rounded-full bg-[var(--color-primary)] px-5 py-2.5 text-xs font-semibold text-white"
                    >
                      Bắt đầu lượt mở mới
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={finderResult.eligiblePool.length === 0}
                      onClick={handleDrawSurprise}
                      className="rounded-full bg-[var(--color-primary)] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      {surpriseItem ? 'Mở món bất ngờ khác' : 'Mở quà bất ngờ'}
                    </button>
                  )}
                </div>
              </div>

              {surpriseItem && (
                <div
                  key={surpriseItem.product.id}
                  className={`mt-4 flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 ${
                    effectiveReducedMotion ? '' : 'gift-reveal'
                  }`}
                >
                  <ProductPhoto
                    productId={surpriseItem.product.id}
                    productName={surpriseItem.product.name}
                    imageUrl={surpriseItem.product.thumbnail_url}
                    className="w-24 h-24 rounded-xl shrink-0"
                  />
                  <div className="flex-1 min-w-0 text-center sm:text-left">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
                      Gợi ý bất ngờ ({surpriseSeenIds.length}/{finderResult.eligiblePool.length})
                    </p>
                    <h4 className="mt-1 text-base font-bold text-[var(--color-text)]">
                      {surpriseItem.product.name}
                    </h4>
                    <p className="text-sm font-bold text-[var(--color-primary)] mt-0.5">
                      {formatVND(surpriseItem.product.price_amount)}
                    </p>
                    <p className="text-xs text-[var(--color-muted)] mt-1">{surpriseItem.reason}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => addProductToGiftBox(surpriseItem.product.id)}
                      className="rounded-full bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
                    >
                      + Hộp quà
                    </button>
                    <Link
                      href={`/san-pham/${surpriseItem.product.id}`}
                      className="rounded-full border border-[var(--color-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--color-text)]"
                    >
                      Xem chi tiết
                    </Link>
                  </div>
                </div>
              )}
            </section>

            {/* AI Gift Assistant Handoff (Editable prompt, never sends private card/recipient/cart) */}
            <section className="rounded-3xl border border-[#5045AE]/20 bg-[#EFEEFA]/60 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#5045AE]">
                    ✦ TRỢ LÝ AI · GỢI Ý TỪ DANH MỤC
                  </p>
                  <h3 className="mt-1 text-base font-bold text-[var(--color-text)]">
                    Cần thêm tư vấn so sánh hoặc đổi tiêu chí?
                  </h3>
                </div>
                {!showAiComposer && (
                  <button
                    type="button"
                    onClick={handlePrepareAiPrompt}
                    className="rounded-full bg-[#5045AE] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95"
                  >
                    ✦ Hỏi AI thêm
                  </button>
                )}
              </div>

              {showAiComposer && (
                <div className="mt-4 space-y-3">
                  <label htmlFor="ai-gift-prompt" className="block text-xs font-medium text-[var(--color-muted)]">
                    Bạn có thể chỉnh sửa câu hỏi trước khi gửi sang Trợ lý AI (không tự đính kèm tên người nhận hay nội dung thiệp):
                  </label>
                  <textarea
                    id="ai-gift-prompt"
                    rows={2}
                    value={aiPromptText}
                    onChange={(e) => setAiPromptText(e.target.value)}
                    className="w-full rounded-xl border border-[#5045AE]/25 bg-white px-4 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[#5045AE]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAiComposer(false)}
                      className="rounded-full border border-[var(--color-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--color-text)]"
                    >
                      Đóng
                    </button>
                    <button
                      type="button"
                      onClick={handleSendToAi}
                      className="rounded-full bg-[#5045AE] px-5 py-2 text-xs font-semibold text-white"
                    >
                      Mở trong Trợ lý AI →
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
