'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import { useToast } from '@/components/ui/Toast';
import {
  CARD_GREETING_SUGGESTIONS,
  CARD_LIMITS,
  CARD_TEMPLATES,
  countGraphemes,
  type GiftRecipientId,
} from '@/lib/noel/gift-engine';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function renderCardPngDataUrl(params: {
  bg: string;
  border: string;
  headingColor: string;
  bodyColor: string;
  signatureColor: string;
  isNoelArt: boolean;
  recipient: string;
  message: string;
  signature: string;
}): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background
  ctx.fillStyle = params.bg;
  ctx.fillRect(0, 0, 1080, 1350);

  // Subtle top gold/ivory hairline frame
  ctx.strokeStyle = params.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 56, 968, 1238);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(72, 72, 936, 1206);

  // Ornamental star mark (minimal Nordic motif)
  ctx.fillStyle = params.headingColor;
  ctx.font = '700 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(params.isNoelArt ? '✦   GIÁNG SINH AN LÀNH   ✦' : '✦   THƯ CHÚC MỪNG   ✦', 540, 210);

  // Decorative divider
  ctx.strokeStyle = params.border;
  ctx.beginPath();
  ctx.moveTo(360, 255);
  ctx.lineTo(720, 255);
  ctx.stroke();

  // Recipient
  ctx.textAlign = 'left';
  ctx.fillStyle = params.headingColor;
  ctx.font = 'italic 54px Lora, Georgia, serif';
  ctx.fillText(params.recipient || 'Gửi người thương,', 130, 410, 820);

  // Body message
  ctx.fillStyle = params.bodyColor;
  ctx.font = '400 44px Lora, Georgia, serif';
  const lines = wrapCanvasText(
    ctx,
    params.message || 'Chúc một mùa lễ thật bình an và ấm áp.',
    820
  );
  let y = 520;
  for (const line of lines.slice(0, 8)) {
    ctx.fillText(line, 130, y);
    y += 68;
  }

  // Signature
  ctx.fillStyle = params.signatureColor;
  ctx.font = 'italic 42px Lora, Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(params.signature || 'SmartShop AI', 950, 1110, 760);

  // Subtle footer mark
  ctx.fillStyle = params.headingColor;
  ctx.globalAlpha = 0.65;
  ctx.font = '600 24px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SmartShop AI · Thiệp điện tử cá nhân', 540, 1225);
  ctx.globalAlpha = 1;

  return canvas.toDataURL('image/png');
}

export default function DigitalCardPage() {
  const { cardDraft, updateCardDraft, resetCardDraft } = useWebNoel();
  const { success, warning } = useToast();

  const [previewPngUrl, setPreviewPngUrl] = useState<string | null>(null);
  const [userEditedMessage, setUserEditedMessage] = useState(false);

  const template =
    CARD_TEMPLATES.find((t) => t.id === cardDraft.templateId) ?? CARD_TEMPLATES[0];

  const suggestions =
    CARD_GREETING_SUGGESTIONS[cardDraft.recipientCategory] ??
    CARD_GREETING_SUGGESTIONS.friends;

  function handleSelectRecipientGroup(group: GiftRecipientId) {
    updateCardDraft({ recipientCategory: group });
    // Never overwrite user's edited message automatically!
    if (!userEditedMessage) {
      updateCardDraft({ message: CARD_GREETING_SUGGESTIONS[group][0] });
    }
  }

  function handleExportPng() {
    const dataUrl = renderCardPngDataUrl({
      bg: template.bg,
      border: template.border,
      headingColor: template.headingColor,
      bodyColor: template.bodyColor,
      signatureColor: template.signatureColor,
      isNoelArt: template.useNoelArt,
      recipient: cardDraft.recipient,
      message: cardDraft.message,
      signature: cardDraft.signature,
    });
    if (!dataUrl) {
      warning('Trình duyệt không hỗ trợ tạo ảnh PNG trực tiếp. Hãy dùng nút Sao chép lời chúc.');
      return;
    }
    setPreviewPngUrl(dataUrl);
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `thiep-giang-sinh-smartshop-${template.id}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      success('Đã tạo và tải xuống thiệp PNG (1080×1350)!');
    } catch {
      success('Đã tạo xong ảnh thiệp PNG (1080×1350). Bạn có thể tải từ khung xem trước.');
    }
  }

  async function handleCopyText() {
    const fullText = `${cardDraft.recipient}\n\n${cardDraft.message}\n\n${cardDraft.signature}`;
    try {
      await navigator.clipboard.writeText(fullText);
      success('Đã sao chép lời chúc vào bộ nhớ tạm.');
    } catch {
      warning('Không thể tự động sao chép, vui lòng chọn trực tiếp nội dung lời chúc.');
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-8 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/qua-tang/hop-qua"
              className="text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-primary)]"
            >
              ← Hộp quà của bạn
            </Link>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-normal text-[var(--color-text)]">
              Viết thiệp Giáng sinh
            </h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Nội dung thiệp chỉ giữ cục bộ trên thiết bị của bạn và tải xuống dạng ảnh PNG 1080×1350.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetCardDraft();
              setUserEditedMessage(false);
            }}
            className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-xs font-semibold text-[var(--color-text)]"
          >
            Đặt lại mẫu
          </button>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] items-start">
          {/* Live Card Preview (matching mobile.webp right panel) */}
          <div className="space-y-4">
            <div
              className="relative mx-auto w-full max-w-md aspect-[4/5] rounded-[24px] p-7 sm:p-9 flex flex-col justify-between shadow-lg transition-colors duration-200"
              style={{
                backgroundColor: template.bg,
                border: `1.5px solid ${template.border}`,
              }}
            >
              <div className="text-center">
                <p
                  className="text-[11px] font-bold uppercase tracking-[0.2em]"
                  style={{ color: template.headingColor }}
                >
                  {template.useNoelArt ? '✦ GIÁNG SINH AN LÀNH ✦' : '✦ LỜI CHÚC MỪNG ✦'}
                </p>
                <div
                  className="mx-auto mt-3 h-px w-24"
                  style={{ backgroundColor: template.border }}
                />
              </div>

              <div className="space-y-4 my-auto py-4">
                <p
                  className="font-display italic text-2xl leading-snug break-words"
                  style={{ color: template.headingColor }}
                >
                  {cardDraft.recipient || 'Gửi người thương,'}
                </p>
                <p
                  className="font-display text-base sm:text-lg leading-relaxed break-words whitespace-pre-wrap"
                  style={{ color: template.bodyColor }}
                >
                  {cardDraft.message || 'Chúc một mùa Giáng sinh thật ấm áp và an lành.'}
                </p>
              </div>

              <div className="flex items-end justify-between border-t pt-4" style={{ borderColor: template.border }}>
                <span className="text-[11px] opacity-70" style={{ color: template.headingColor }}>
                  SmartShop AI
                </span>
                <p
                  className="font-display italic text-base text-right break-words"
                  style={{ color: template.signatureColor }}
                >
                  {cardDraft.signature || 'SmartShop AI'}
                </p>
              </div>
            </div>

            {/* Template Swatches */}
            <div className="mx-auto max-w-md flex flex-wrap items-center justify-center gap-2">
              {CARD_TEMPLATES.map((tpl) => {
                const active = cardDraft.templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => updateCardDraft({ templateId: tpl.id })}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 rounded-full border border-black/15"
                      style={{ backgroundColor: tpl.swatch }}
                    />
                    <span>{tpl.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editor Panel */}
          <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-7 shadow-xs space-y-5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="card-recipient" className="text-xs font-bold text-[var(--color-text)]">
                  Lời chào người nhận
                </label>
                <span className="text-[11px] text-[var(--color-muted)]">
                  {countGraphemes(cardDraft.recipient)}/{CARD_LIMITS.recipient}
                </span>
              </div>
              <input
                id="card-recipient"
                type="text"
                value={cardDraft.recipient}
                onChange={(e) => updateCardDraft({ recipient: e.target.value })}
                placeholder="Gửi Minh Anh,"
                className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="card-message" className="text-xs font-bold text-[var(--color-text)]">
                  Lời chúc Giáng sinh
                </label>
                <span className="text-[11px] text-[var(--color-muted)]">
                  {countGraphemes(cardDraft.message)}/{CARD_LIMITS.message}
                </span>
              </div>
              <textarea
                id="card-message"
                rows={4}
                value={cardDraft.message}
                onChange={(e) => {
                  setUserEditedMessage(true);
                  updateCardDraft({ message: e.target.value });
                }}
                placeholder="Viết lời chúc của riêng bạn..."
                className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            {/* Greeting Suggestions */}
            <div>
              <p className="text-xs font-bold text-[var(--color-text)] mb-2">
                Gợi ý lời chúc theo đối tượng
              </p>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {(
                  [
                    ['friends', 'Bạn bè'],
                    ['family', 'Người thân'],
                    ['colleague', 'Đồng nghiệp'],
                    ['self', 'Bản thân'],
                  ] as [GiftRecipientId, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectRecipientGroup(id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      cardDraft.recipientCategory === id
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--color-surface-tint)] text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {suggestions.map((text, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setUserEditedMessage(true);
                      updateCardDraft({ message: text });
                    }}
                    className="w-full text-left rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-primary)]/40 transition"
                  >
                    “{text}”
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="card-signature" className="text-xs font-bold text-[var(--color-text)]">
                  Chữ ký
                </label>
                <span className="text-[11px] text-[var(--color-muted)]">
                  {countGraphemes(cardDraft.signature)}/{CARD_LIMITS.signature}
                </span>
              </div>
              <input
                id="card-signature"
                type="text"
                value={cardDraft.signature}
                onChange={(e) => updateCardDraft({ signature: e.target.value })}
                placeholder="Từ bạn thân"
                className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleExportPng}
                className="flex-1 rounded-full bg-[var(--color-primary)] px-6 py-3 text-sm font-bold text-white hover:opacity-95 transition"
              >
                Lưu thiệp PNG (1080×1350)
              </button>
              <button
                type="button"
                onClick={handleCopyText}
                className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-5 py-3 text-sm font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-tint)] transition"
              >
                Sao chép lời chúc
              </button>
            </div>
          </div>
        </div>

        {/* Rendered PNG Preview Modal */}
        {previewPngUrl && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Xem trước ảnh thiệp PNG"
              className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Ảnh thiệp PNG (1080×1350)</h2>
                <button
                  type="button"
                  onClick={() => setPreviewPngUrl(null)}
                  className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
                >
                  Đóng
                </button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewPngUrl}
                alt="Thiệp Giáng sinh đã xuất PNG"
                className="w-full rounded-2xl border border-slate-200"
              />
              <a
                href={previewPngUrl}
                download={`thiep-giang-sinh-smartshop-${template.id}.png`}
                className="block w-full text-center rounded-full bg-[#093E33] py-2.5 text-xs font-bold text-white"
              >
                Tải lại ảnh PNG
              </a>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
