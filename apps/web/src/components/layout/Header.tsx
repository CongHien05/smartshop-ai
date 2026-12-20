'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DEMO_MODE, MOCK_CUSTOMER_PROFILE } from '@/lib/mocks';
import { getInitials } from '@/lib/utils';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';
import { useWebNoel } from '@/components/providers/WebNoelProvider';

function SearchIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7 7 0 115.65 5.65a7 7 0 0111.0 11.0z" />
    </svg>
  );
}

function HeartIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      className="w-5 h-5"
      fill={filled ? 'currentColor' : 'none'}
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.9}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
      />
    </svg>
  );
}

function CartIcon({ count, isNoel }: { count?: number; isNoel: boolean }) {
  return (
    <span className="relative inline-flex">
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
      </svg>
      {count && count > 0 ? (
        <span
          className={`absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10px] font-bold flex items-center justify-center ${
            isNoel ? 'bg-[#A52638]' : 'bg-indigo-600'
          }`}
        >
          {count > 9 ? '9+' : count}
        </span>
      ) : null}
    </span>
  );
}

function SparkleIcon() {
  return (
    <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2l1.6 4.8L18.4 8.4l-4.8 1.6L12 14.8l-1.6-4.8L5.6 8.4l4.8-1.6L12 2z" />
    </svg>
  );
}

function HamburgerIcon({ open }: { open: boolean }) {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      {open ? (
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
      ) : (
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
      )}
    </svg>
  );
}

function SearchBar({ className = '', isNoel }: { className?: string; isNoel: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/san-pham?q=${encodeURIComponent(q)}` : '/san-pham');
  }

  return (
    <form onSubmit={handleSubmit} role="search" className={`flex items-center ${className}`}>
      <div
        className={`flex w-full items-center overflow-hidden rounded-full border transition ${
          isNoel
            ? 'border-[#E2DED4] bg-white focus-within:border-[#093E33] focus-within:ring-2 focus-within:ring-[#093E33]/15'
            : 'border-slate-200 bg-slate-50 focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-200'
        }`}
      >
        <label htmlFor="main-search" className="sr-only">
          Tìm kiếm sản phẩm
        </label>
        <div className="pl-4 text-[var(--color-muted)]">
          <SearchIcon />
        </div>
        <input
          id="main-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isNoel ? 'Tìm món quà bạn thích' : 'Bạn đang tìm kiếm sản phẩm gì?'}
          className="min-w-0 flex-1 bg-transparent py-2.5 px-3 text-sm text-[var(--color-text)] placeholder-[var(--color-placeholder)] outline-none"
          autoComplete="off"
        />
        <Link
          href={query.trim() ? `/ai?q=${encodeURIComponent(query.trim())}` : '/ai'}
          className="shrink-0 mr-1.5 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[#5045AE] bg-[#EFEEFA] hover:bg-[#E3E0F6] transition"
        >
          <SparkleIcon />
          <span>Hỏi AI</span>
        </Link>
      </div>
    </form>
  );
}

function UserMenu({ isNoel }: { isNoel: boolean }) {
  const [open, setOpen] = useState(false);
  const profile = DEMO_MODE ? MOCK_CUSTOMER_PROFILE : null;

  if (!profile) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/dang-nhap"
          className="text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] transition px-2 py-1.5"
        >
          Đăng nhập
        </Link>
        <Link
          href="/dang-ky"
          className="inline-flex items-center rounded-full bg-[var(--color-primary)] px-3.5 py-2 text-sm font-semibold text-white hover:opacity-95 transition"
        >
          Đăng ký
        </Link>
      </div>
    );
  }

  const initials = getInitials(profile.display_name);
  const isSeller = profile.roles.includes('seller');
  const isAdmin = profile.roles.includes('admin');

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="true"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full p-1.5 hover:bg-black/5 transition"
        aria-label={`Tài khoản: ${profile.display_name ?? 'Người dùng'}`}
      >
        <span
          className={`w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 ${
            isNoel ? 'bg-[#093E33]' : 'bg-indigo-600'
          }`}
        >
          {initials}
        </span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl bg-white border border-[var(--color-border)] shadow-xl z-20 py-1.5">
            <div className="px-4 py-2.5 border-b border-[var(--color-border)]">
              <p className="text-sm font-semibold text-[var(--color-text)] truncate">
                {profile.display_name}
              </p>
              <div className="flex flex-wrap gap-1 mt-1">
                {profile.roles.map((r) => (
                  <span
                    key={r}
                    className="text-[10px] font-semibold bg-[var(--color-primary-light)] text-[var(--color-primary)] px-2 py-0.5 rounded-full capitalize"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
            <nav className="py-1">
              <Link
                href="/tai-khoan"
                className="flex items-center gap-2 px-4 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]"
                onClick={() => setOpen(false)}
              >
                Hồ sơ & Giao diện
              </Link>
              <Link
                href="/qua-tang/da-luu"
                className="flex items-center gap-2 px-4 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]"
                onClick={() => setOpen(false)}
              >
                Sản phẩm đã lưu
              </Link>
              <Link
                href="/qua-tang/hop-qua"
                className="flex items-center gap-2 px-4 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]"
                onClick={() => setOpen(false)}
              >
                Hộp quà của tôi
              </Link>
              <Link
                href="/don-hang"
                className="flex items-center gap-2 px-4 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]"
                onClick={() => setOpen(false)}
              >
                Đơn hàng của tôi
              </Link>
              {isSeller && (
                <Link
                  href="/seller"
                  className="flex items-center gap-2 px-4 py-2 text-sm text-[var(--color-primary)] font-semibold hover:bg-[var(--color-primary-light)]"
                  onClick={() => setOpen(false)}
                >
                  Cổng Seller
                </Link>
              )}
              {isAdmin && (
                <Link
                  href="/admin"
                  className="flex items-center gap-2 px-4 py-2 text-sm text-purple-700 font-semibold hover:bg-purple-50"
                  onClick={() => setOpen(false)}
                >
                  Quản trị
                </Link>
              )}
              <div className="border-t border-[var(--color-border)] mt-1 pt-1">
                <Link
                  href="/dang-xuat"
                  className="flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                  onClick={() => setOpen(false)}
                >
                  Đăng xuất
                </Link>
              </div>
            </nav>
          </div>
        </>
      )}
    </div>
  );
}

function MobileMenu({
  open,
  onClose,
  totalCartQty,
  wishlistCount,
  giftBoxCount,
}: {
  open: boolean;
  onClose: () => void;
  totalCartQty: number;
  wishlistCount: number;
  giftBoxCount: number;
}) {
  const pathname = usePathname();
  useEffect(() => {
    onClose();
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  return (
    <div
      className="border-t border-[var(--color-border)] bg-[var(--color-surface)] lg:hidden"
      id="mobile-menu"
      role="navigation"
      aria-label="Menu di động"
    >
      <div className="max-w-7xl mx-auto px-4 py-4 space-y-1">
        <Link href="/san-pham" className="block px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
          Sản phẩm
        </Link>
        <Link href="/video" className="block px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
          Video Shopping
        </Link>
        <Link href="/qua-tang" className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary-light)]" onClick={onClose}>
          Tìm quà theo ngân sách
        </Link>
        <Link href="/qua-tang/hop-qua" className="flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
          <span>Hộp quà</span>
          {giftBoxCount > 0 && (
            <span className="rounded-full bg-[var(--color-primary-light)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
              {giftBoxCount}
            </span>
          )}
        </Link>
        <Link href="/qua-tang/thiep" className="block px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
          Viết thiệp Giáng sinh
        </Link>
        <Link href="/qua-tang/da-luu" className="flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
          <span>Đã lưu</span>
          {wishlistCount > 0 && (
            <span className="rounded-full bg-[var(--color-saved-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-saved)]">
              {wishlistCount}
            </span>
          )}
        </Link>
        <Link href="/ai" className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-[#5045AE] hover:bg-[#EFEEFA]" onClick={onClose}>
          ✦ Hỏi AI Shopping
        </Link>
        <div className="border-t border-[var(--color-border)] pt-2 mt-2 space-y-1">
          <Link href="/so-sanh" className="block px-3 py-2 rounded-xl text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
            So sánh sản phẩm
          </Link>
          <Link href="/ngan-sach" className="block px-3 py-2 rounded-xl text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
            Kiểm soát ngân sách
          </Link>
          <Link href="/intent-pilot" className="block px-3 py-2 rounded-xl text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
            IntentPilot
          </Link>
          <Link href="/ai-lab" className="block px-3 py-2 rounded-xl text-sm text-[var(--color-muted)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
            AI Evaluation Lab
          </Link>
          <Link href="/gio-hang" className="flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
            <span>Giỏ hàng</span>
            {totalCartQty > 0 && (
              <span className="rounded-full bg-[var(--color-saved)] px-2 py-0.5 text-[11px] font-bold text-white">
                {totalCartQty}
              </span>
            )}
          </Link>
          <Link href="/tai-khoan" className="block px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-tint)]" onClick={onClose}>
            Tài khoản & Giao diện
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const { totalCartQty, compareIds } = useWebCommerce();
  const { isNoel, wishlistIds, giftBox } = useWebNoel();

  const isPortal = pathname.startsWith('/seller') || pathname.startsWith('/admin');

  if (isPortal) {
    return (
      <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur">
        <div className="mx-auto flex items-center justify-between max-w-7xl px-4 py-3 lg:px-8">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <LogoMark isNoel={isNoel} />
            <span className="text-lg font-extrabold tracking-tight text-[var(--color-text)]">
              SmartShop <span className="text-[var(--color-primary)]">AI</span>
            </span>
          </Link>
          <Link href="/" className="text-sm text-[var(--color-muted)] hover:text-[var(--color-text)] transition">
            ← Về trang chính
          </Link>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-bg)]/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-3 sm:px-4 lg:px-6 xl:px-8">
        <div className="flex items-center gap-2 xl:gap-4 py-3 sm:py-3.5 min-w-0">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-2 shrink-0 min-w-0" aria-label="SmartShop AI — Trang chủ">
            <LogoMark isNoel={isNoel} />
            <span className="text-[15px] sm:text-lg font-extrabold tracking-tight text-[var(--color-text)] whitespace-nowrap">
              SmartShop <span className="text-[var(--color-primary)]">AI</span>
            </span>
            {DEMO_MODE && (
              <span className="hidden sm:inline-flex items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-muted)]">
                Demo
              </span>
            )}
          </Link>

          {/* Primary Nav Links (clean editorial density matching web.webp) */}
          <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 ml-1 xl:ml-2 shrink-0" aria-label="Điều hướng chính">
            <Link
              href="/san-pham"
              className={`px-2.5 xl:px-3 py-2 text-sm font-medium rounded-full whitespace-nowrap transition ${
                pathname.startsWith('/san-pham')
                  ? 'text-[var(--color-primary)] bg-[var(--color-primary-light)] font-semibold'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-black/5'
              }`}
            >
              Sản phẩm
            </Link>
            <Link
              href="/video"
              className={`px-2.5 xl:px-3 py-2 text-sm font-medium rounded-full whitespace-nowrap transition ${
                pathname.startsWith('/video')
                  ? 'text-[var(--color-primary)] bg-[var(--color-primary-light)] font-semibold'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-black/5'
              }`}
            >
              Video
            </Link>
            <Link
              href="/qua-tang/hop-qua"
              className={`inline-flex items-center gap-1 px-2.5 xl:px-3 py-2 text-sm font-medium rounded-full whitespace-nowrap transition ${
                pathname.startsWith('/qua-tang')
                  ? 'text-[var(--color-primary)] bg-[var(--color-primary-light)] font-semibold'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-black/5'
              }`}
            >
              <span>Hộp quà</span>
              {giftBox.productIds.length > 0 && (
                <span className="rounded-full bg-[var(--color-primary-light)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-primary)]">
                  {giftBox.productIds.length}
                </span>
              )}
            </Link>
            <Link
              href="/so-sanh"
              className={`inline-flex items-center gap-1 px-2.5 xl:px-3 py-2 text-sm font-medium rounded-full whitespace-nowrap transition ${
                pathname.startsWith('/so-sanh')
                  ? 'text-[var(--color-primary)] bg-[var(--color-primary-light)] font-semibold'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-black/5'
              }`}
            >
              <span>So sánh</span>
              {compareIds.length > 0 && (
                <span className="rounded-full bg-[var(--color-primary-light)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-primary)]">
                  {compareIds.length}
                </span>
              )}
            </Link>
          </nav>

          {/* Search Pill + Ask AI */}
          <div className="hidden md:flex min-w-0 flex-1 max-w-xs xl:max-w-md ml-auto">
            <Suspense fallback={<div className="h-10 w-full rounded-full bg-black/5" />}>
              <SearchBar className="w-full min-w-0" isNoel={isNoel} />
            </Suspense>
          </div>

          {/* Right Action Icons */}
          <div className="flex items-center gap-0.5 sm:gap-1 xl:gap-1.5 ml-auto md:ml-1 xl:ml-2 shrink-0">
            <Link
              href="/qua-tang/da-luu"
              aria-label={`Đã lưu (${wishlistIds.length} sản phẩm)`}
              className="relative p-1.5 sm:p-2 rounded-full text-[var(--color-text-secondary)] hover:bg-black/5 transition"
            >
              <HeartIcon filled={wishlistIds.length > 0} />
              {wishlistIds.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--color-saved)] text-white text-[10px] font-bold flex items-center justify-center">
                  {wishlistIds.length > 9 ? '9+' : wishlistIds.length}
                </span>
              )}
            </Link>

            <Link
              href="/gio-hang"
              aria-label={`Giỏ hàng (${totalCartQty} sản phẩm)`}
              className="p-1.5 sm:p-2 rounded-full text-[var(--color-text-secondary)] hover:bg-black/5 transition"
            >
              <CartIcon count={totalCartQty} isNoel={isNoel} />
            </Link>

            <UserMenu isNoel={isNoel} />

            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
              aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
              className="lg:hidden p-1.5 sm:p-2 rounded-full text-[var(--color-text-secondary)] hover:bg-black/5 transition"
            >
              <HamburgerIcon open={mobileOpen} />
            </button>
          </div>
        </div>

        {/* Search (mobile) */}
        <div className="pb-3 md:hidden">
          <Suspense fallback={<div className="h-10 w-full rounded-full bg-black/5" />}>
            <SearchBar className="w-full" isNoel={isNoel} />
          </Suspense>
        </div>
      </div>

      <MobileMenu
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        totalCartQty={totalCartQty}
        wishlistCount={wishlistIds.length}
        giftBoxCount={giftBox.productIds.length}
      />
    </header>
  );
}

function LogoMark({ isNoel }: { isNoel: boolean }) {
  return (
    <span
      className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-white shrink-0 transition ${
        isNoel ? 'bg-[#093E33]' : 'bg-indigo-600'
      }`}
      aria-hidden="true"
    >
      <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor" viewBox="0 0 24 24">
        <path d="M12 2l2.1 6.4L20.5 10.5l-6.4 2.1L12 19l-2.1-6.4L3.5 10.5l6.4-2.1L12 2z" />
      </svg>
    </span>
  );
}
