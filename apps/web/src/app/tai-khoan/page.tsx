'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { MOCK_CUSTOMER_PROFILE } from '@/lib/mocks';
import { getInitials } from '@/lib/utils';
import { Card, Button, Input, Badge } from '@/components/ui/index';
import { useToast } from '@/components/ui/Toast';
import { useWebNoel } from '@/components/providers/WebNoelProvider';
import { useWebPulse } from '@/components/providers/WebPulseProvider';
import { formatPulseClock } from '@/lib/pulse/pulse-media';
import type { SeasonThemeMode } from '@/lib/noel/theme-season';

const THEME_OPTIONS: { mode: SeasonThemeMode; label: string; desc: string }[] = [
  { mode: 'auto', label: 'Tự động', desc: 'Tự bật Giáng sinh từ 01/12 đến 26/12 (giờ VN)' },
  { mode: 'classic', label: 'Giao diện thường', desc: 'Tắt hoàn toàn trang trí mùa lễ' },
  { mode: 'noel', label: 'Giáng sinh', desc: 'Luôn dùng bảng màu Rừng thông & Vàng champagne' },
];

export default function ProfilePage() {
  const { success } = useToast();
  const {
    themeMode,
    activeTheme,
    festiveEffects,
    osReducedMotion,
    storageNotice,
    setThemeMode,
    setFestiveEffects,
    wishlistIds,
    giftBox,
  } = useWebNoel();
  const {
    likedVideoIds,
    pinnedMoments,
    removePinnedMoment,
    undoRemovePinnedMoment,
    lastRemovedPin,
  } = useWebPulse();

  const profile = MOCK_CUSTOMER_PROFILE;
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile.display_name ?? '');
  const [loading, setLoading] = useState(false);
  const [nameError, setNameError] = useState('');

  async function handleSave() {
    if (!displayName.trim()) {
      setNameError('Tên không được để trống.');
      return;
    }
    setLoading(true);
    setNameError('');
    await new Promise((r) => setTimeout(r, 400));
    success('Đã cập nhật tên hiển thị (Demo).');
    setEditing(false);
    setLoading(false);
  }

  const roleLabel: Record<string, string> = {
    customer: 'Khách hàng',
    seller: 'Người bán',
    admin: 'Quản trị viên',
  };
  const roleVariant: Record<string, 'default' | 'primary' | 'success' | 'warning'> = {
    customer: 'default',
    seller: 'primary',
    admin: 'warning',
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 mx-auto max-w-2xl w-full px-4 py-8 lg:px-8 space-y-5">
        <h1 className="font-display text-3xl font-normal text-[var(--color-text)]">
          Hồ sơ & Giao diện
        </h1>

        <div className="rounded-2xl bg-[var(--color-surface-tint)] border border-[var(--color-border)] px-4 py-3">
          <p className="text-xs text-[var(--color-muted)] font-medium">
            Chế độ Demo — Hiển thị dữ liệu mô phỏng · Đổi giao diện không làm mất giỏ hàng hay dữ liệu đang xem.
          </p>
        </div>

        {/* Avatar + name */}
        <Card>
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-[var(--color-primary)] flex items-center justify-center text-2xl font-black text-white shrink-0">
              {getInitials(displayName || profile.display_name)}
            </div>
            <div className="min-w-0 flex-1">
              {editing ? (
                <div className="flex items-start gap-3">
                  <div className="flex-1">
                    <Input
                      id="displayName"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      error={nameError}
                      placeholder="Tên hiển thị"
                      aria-label="Tên hiển thị"
                    />
                  </div>
                  <div className="flex gap-2 mt-0.5 shrink-0">
                    <Button size="sm" onClick={handleSave} loading={loading}>
                      Lưu
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing(false);
                        setDisplayName(profile.display_name ?? '');
                        setNameError('');
                      }}
                    >
                      Hủy
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div>
                    <p className="font-bold text-[var(--color-text)] text-lg">
                      {displayName || profile.display_name || 'Chưa đặt tên'}
                    </p>
                    <p className="text-sm text-[var(--color-muted)]">ID: {profile.id}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="ml-auto p-2 rounded-lg text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-black/5 transition"
                    aria-label="Chỉnh sửa tên"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {profile.roles.map((r) => (
                  <Badge key={r} variant={roleVariant[r] ?? 'default'}>
                    {roleLabel[r] ?? r}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Seasonal Theme & Reduced Motion Card */}
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-bold text-[var(--color-text)]">Giao diện theo mùa</h2>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">
                Đang hiển thị:{' '}
                <strong className="text-[var(--color-primary)]">
                  {activeTheme === 'noel' ? 'Giáng sinh (Noel)' : 'Giao diện thường'}
                </strong>
              </p>
            </div>
            <span className="rounded-full bg-[var(--color-primary-light)] px-3 py-1 text-[11px] font-bold text-[var(--color-primary)]">
              {themeMode === 'auto'
                ? 'Tự động'
                : themeMode === 'noel'
                ? 'Giáng sinh'
                : 'Thường'}
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Chọn giao diện theo mùa">
            {THEME_OPTIONS.map((opt) => {
              const selected = themeMode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setThemeMode(opt.mode)}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/70'
                      : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-primary)]/40'
                  }`}
                >
                  <p className="text-sm font-bold text-[var(--color-text)]">{opt.label}</p>
                  <p className="mt-1 text-[11px] text-[var(--color-muted)] leading-snug">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Festive Effects / Reduced Motion Switch */}
          <div className="mt-4 pt-4 border-t border-[var(--color-border)] flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[var(--color-text)]">Hiệu ứng lễ hội</p>
              <p className="text-xs text-[var(--color-muted)]">
                {osReducedMotion
                  ? 'Hệ điều hành đang bật Giảm chuyển động (ưu tiên cao nhất).'
                  : 'Tắt mục này để giảm chuyển động khi mở quà và chuyển cảnh.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={festiveEffects && !osReducedMotion}
              disabled={osReducedMotion}
              onClick={() => setFestiveEffects(!festiveEffects)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
                festiveEffects && !osReducedMotion
                  ? 'bg-[var(--color-primary)]'
                  : 'bg-slate-300'
              } disabled:opacity-50`}
              aria-label="Bật hoặc tắt hiệu ứng lễ hội"
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  festiveEffects && !osReducedMotion ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {storageNotice && (
            <p className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              {storageNotice}
            </p>
          )}
        </Card>

        {/* Pulse Video Pinned Moments & Liked Videos */}
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-bold text-[var(--color-text)]">
                Mốc video đã ghim ({pinnedMoments.length})
              </h2>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">
                Nhấn mốc để tua đúng giây đã lưu mà không ghi đè tiến độ xem khác.
              </p>
            </div>
            <Link
              href="/video?tab=liked"
              className="rounded-full bg-[var(--color-primary-light)] px-3 py-1.5 text-xs font-bold text-[var(--color-primary)] hover:opacity-90 transition"
            >
              Video đã thích ({likedVideoIds.length}) →
            </Link>
          </div>

          {lastRemovedPin && (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-[#17181F] px-3.5 py-2.5 text-xs text-white">
              <span>Đã bỏ ghim mốc {formatPulseClock(lastRemovedPin.timestampSec)}.</span>
              <button
                type="button"
                onClick={undoRemovePinnedMoment}
                className="rounded-full bg-[#D1FF51] px-3 py-1 text-[11px] font-extrabold text-[#101409]"
              >
                Hoàn tác
              </button>
            </div>
          )}

          {pinnedMoments.length === 0 ? (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-4 text-xs text-[var(--color-muted)] flex flex-wrap items-center justify-between gap-3">
              <span>Chưa có khoảnh khắc nào được ghim trong Video Shopping.</span>
              <Link href="/video" className="font-bold text-[var(--color-primary)] hover:underline">
                Mở Video Feed →
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {pinnedMoments.map((pin) => (
                <div
                  key={pin.id}
                  className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5"
                >
                  <Link
                    href={`/video?v=${encodeURIComponent(pin.videoId)}&t=${pin.timestampSec}&req=acc-${encodeURIComponent(pin.id)}`}
                    className="flex items-center gap-3 min-w-0 flex-1 group"
                  >
                    <span className="shrink-0 rounded-lg bg-[#17181F] px-2.5 py-1 font-mono text-xs font-extrabold text-[#D1FF51] tabular-nums">
                      {formatPulseClock(pin.timestampSec)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--color-text)] truncate group-hover:text-[var(--color-primary)]">
                        {pin.hook || pin.videoId}
                      </p>
                      <p className="text-[11px] text-[var(--color-muted)]">
                        Mở đúng khoảnh khắc trong Video Feed →
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => removePinnedMoment(pin.id)}
                    aria-label={`Bỏ ghim mốc ${formatPulseClock(pin.timestampSec)}`}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-muted)] hover:text-red-600 hover:bg-red-50 transition shrink-0"
                  >
                    Xóa
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Quick links */}
        <Card>
          <h2 className="font-bold text-[var(--color-text)] mb-4">Quà tặng & Mua sắm</h2>
          <nav className="space-y-1">
            {[
              { href: '/qua-tang', label: 'Tìm quà theo ngân sách', desc: 'Gợi ý 3 bước & Mở quà bất ngờ' },
              {
                href: '/qua-tang/hop-qua',
                label: `Hộp quà của tôi (${giftBox.productIds.length}/3)`,
                desc: 'Ghép 1–3 món cùng ngân sách & đổi món nhanh',
              },
              { href: '/qua-tang/thiep', label: 'Viết thiệp Giáng sinh', desc: 'Tạo và tải ảnh thiệp PNG 1080×1350' },
              {
                href: '/qua-tang/da-luu',
                label: `Sản phẩm đã lưu (${wishlistIds.length})`,
                desc: 'Danh sách yêu thích tách riêng với So sánh',
              },
              { href: '/don-hang', label: 'Đơn hàng của tôi', desc: 'Xem lịch sử và theo dõi đơn hàng' },
              { href: '/gio-hang', label: 'Giỏ hàng', desc: 'Xem và quản lý giỏ hàng theo từng cửa hàng' },
              { href: '/dia-chi', label: 'Địa chỉ giao hàng', desc: 'Quản lý địa chỉ nhận hàng' },
              { href: '/dang-ky-seller', label: 'Đăng ký Người bán', desc: 'Mở cửa hàng trên SmartShop AI' },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between px-4 py-3 rounded-xl hover:bg-[var(--color-surface-tint)] transition group"
              >
                <div>
                  <p className="text-sm font-semibold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition">
                    {item.label}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">{item.desc}</p>
                </div>
                <span aria-hidden="true" className="text-[var(--color-muted)] group-hover:text-[var(--color-primary)]">
                  →
                </span>
              </Link>
            ))}
            <div className="border-t border-[var(--color-border)] pt-1 mt-1">
              <Link
                href="/dang-xuat"
                className="flex items-center gap-2 px-4 py-3 rounded-xl hover:bg-red-50 transition text-red-600"
              >
                <span className="text-sm font-semibold">Đăng xuất</span>
              </Link>
            </div>
          </nav>
        </Card>
      </main>
      <Footer />
    </div>
  );
}
