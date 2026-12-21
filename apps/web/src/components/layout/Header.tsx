"use client";

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DEMO_MODE } from '@/lib/mocks';
import { useAuth } from '@/components/auth/AuthProvider';
import { CART_UPDATED_EVENT, requestBusiness } from '@/lib/api/commerce';
import type { Cart } from '@/lib/types';
import { getInitials } from '@/lib/utils';

// ---- Icons ----

function SearchIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7 7 0 115.65 5.65a7 7 0 0111.0 11.0z" />
    </svg>
  );
}

function CartIcon({ count }: { count?: number }) {
  return (
    <span className="relative inline-flex items-center justify-center">
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
      {count && count > 0 ? (
        <span
          data-testid="header-cart-badge"
          className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center leading-none"
        >
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </span>
  );
}

function VideoIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2l1.5 4.5L18 8l-4.5 1.5L12 14l-1.5-4.5L6 8l4.5-1.5L12 2z" />
      <path d="M6 16l.75 2.25L9 19l-2.25.75L6 22l-.75-2.25L3 19l2.25-.75L6 16z" opacity=".6" />
      <path d="M18 2l.5 1.5L20 4l-1.5.5L18 6l-.5-1.5L16 4l1.5-.5L18 2z" opacity=".6" />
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

// ---- Live Cart Count Hook ----

function useLiveCartCount(): number {
  const { profile, status } = useAuth();
  const isBuyer = Boolean(
    status === 'authenticated' &&
      profile &&
      (profile.roles.includes('customer') || profile.roles.includes('seller'))
  );
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!isBuyer) {
      return;
    }

    let active = true;
    const sumCart = (cart: Cart) => cart.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    const fetchCount = () => {
      void requestBusiness<Cart>('/cart')
        .then((cart) => {
          if (active) setCount(sumCart(cart));
        })
        .catch(() => {
          // Non-blocking badge fetch
        });
    };

    fetchCount();

    const onCartEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<Cart | null>).detail;
      if (detail && Array.isArray(detail.items)) {
        setCount(sumCart(detail));
      } else {
        fetchCount();
      }
    };

    window.addEventListener(CART_UPDATED_EVENT, onCartEvent);
    return () => {
      active = false;
      window.removeEventListener(CART_UPDATED_EVENT, onCartEvent);
    };
  }, [isBuyer, profile?.id]);

  return isBuyer ? count : 0;
}

// ---- Search Bar ----

function SearchBar({ className = '' }: { className?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get('q') ?? '';
  const [draft, setDraft] = useState<{ base: string; value: string }>({
    base: urlQuery,
    value: urlQuery,
  });
  const query = draft.base === urlQuery ? draft.value : urlQuery;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/san-pham?q=${encodeURIComponent(q)}` : '/san-pham');
  }

  return (
    <form onSubmit={handleSubmit} role="search" className={`flex items-center ${className}`}>
      <div className="flex w-full items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-200">
        <label htmlFor="main-search" className="sr-only">Tìm kiếm sản phẩm</label>
        <div className="pl-3.5 text-slate-400 shrink-0">
          <SearchIcon />
        </div>
        <input
          id="main-search"
          type="search"
          value={query}
          onChange={e => setDraft({ base: urlQuery, value: e.target.value })}
          placeholder="Tìm sản phẩm..."
          className="min-w-0 flex-1 bg-transparent py-2 px-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none"
          autoComplete="off"
        />
        <button
          type="submit"
          className="shrink-0 m-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition whitespace-nowrap"
        >
          Tìm
        </button>
      </div>
    </form>
  );
}

// ---- Smart Tools Dropdown (keeps desktop header strictly single-row from 1024px to 1920px) ----

function ToolsDropdown() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isToolRoute = ['/so-sanh', '/ngan-sach', '/intent-pilot', '/ai-lab'].some((p) => pathname.startsWith(p));

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        className={`flex items-center gap-1 px-2.5 py-2 text-sm font-medium rounded-lg transition whitespace-nowrap shrink-0 ${
          isToolRoute
            ? 'text-indigo-700 bg-indigo-50'
            : 'text-slate-600 hover:text-indigo-600 hover:bg-indigo-50'
        }`}
      >
        <span>Công cụ</span>
        <svg className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute right-0 top-full mt-1.5 w-60 rounded-2xl bg-white border border-slate-100 shadow-xl z-20 py-1.5">
            <Link href="/so-sanh" onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-slate-50 transition">
              <p className="text-sm font-semibold text-slate-800">So sánh sản phẩm</p>
              <p className="text-xs text-slate-500">Đối chiếu 2–4 sản phẩm thực tế</p>
            </Link>
            <Link href="/ngan-sach" onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-slate-50 transition">
              <p className="text-sm font-semibold text-slate-800">Kiểm soát ngân sách</p>
              <p className="text-xs text-slate-500">Lọc sản phẩm phù hợp chi tiêu</p>
            </Link>
            <Link href="/intent-pilot" onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-slate-50 transition">
              <p className="text-sm font-semibold text-slate-800">Lập kế hoạch mua sắm</p>
              <p className="text-xs text-slate-500">Gợi ý combo theo mục tiêu</p>
            </Link>
            <div className="border-t border-slate-100 my-1" />
            <Link href="/ai-lab" onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-slate-50 transition">
              <p className="text-sm font-semibold text-indigo-700">Phòng thí nghiệm AI</p>
              <p className="text-xs text-slate-500">Kết quả thực nghiệm mô hình</p>
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

// ---- User Menu ----

function UserMenu() {
  const [open, setOpen] = useState(false);
  const { profile, status } = useAuth();

  if (status === 'loading') {
    return (
      <div
        className="h-9 w-20 rounded-xl bg-slate-100 animate-pulse shrink-0"
        aria-label="Đang kiểm tra phiên đăng nhập"
      />
    );
  }

  if (!profile) {
    return (
      <div className="flex items-center gap-1.5 shrink-0">
        <Link
          href="/dang-nhap"
          className="inline-flex items-center justify-center min-h-10 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-700 hover:text-indigo-600 hover:bg-slate-100 transition whitespace-nowrap shrink-0"
        >
          Đăng nhập
        </Link>
        <Link
          href="/dang-ky"
          className="hidden sm:inline-flex items-center justify-center min-h-10 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition shadow-sm whitespace-nowrap shrink-0"
        >
          Đăng ký
        </Link>
      </div>
    );
  }

  const initials = getInitials(profile.display_name);
  const isBuyer = profile.roles.includes('customer') || profile.roles.includes('seller');
  const isSeller = profile.roles.includes('seller');
  const isAdmin = profile.roles.includes('admin');

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="true"
        aria-expanded={open}
        className="flex items-center gap-2 min-h-10 rounded-xl px-2 py-1.5 hover:bg-slate-100 transition"
        aria-label={`Tài khoản: ${profile.display_name ?? 'Người dùng'}`}
      >
        <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
          {initials}
        </span>
        <span className="hidden xl:block text-sm font-medium text-slate-700 max-w-24 truncate">
          {profile.display_name ?? 'Tài khoản'}
        </span>
        <svg className="w-3.5 h-3.5 text-slate-400 hidden xl:block" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute right-0 top-full mt-1.5 w-52 rounded-2xl bg-white border border-slate-100 shadow-xl z-20 py-1.5">
            <div className="px-4 py-2.5 border-b border-slate-100">
              <p className="text-sm font-semibold text-slate-900 truncate">{profile.display_name ?? 'Thành viên'}</p>
              <div className="flex flex-wrap gap-1 mt-1">
                {profile.roles.map(r => (
                  <span key={r} className="text-[10px] font-medium bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded-full capitalize">{r}</span>
                ))}
              </div>
            </div>
            <nav className="py-1">
              <Link href="/tai-khoan" className="flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50" onClick={() => setOpen(false)}>Hồ sơ cá nhân</Link>
              {isBuyer && (
                <Link href="/don-hang" className="flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50" onClick={() => setOpen(false)}>Đơn hàng của tôi</Link>
              )}
              {isSeller && (
                <Link href="/seller" className="flex items-center gap-2 px-4 py-2 text-sm text-indigo-600 font-medium hover:bg-indigo-50" onClick={() => setOpen(false)}>Cổng Seller</Link>
              )}
              {isAdmin && (
                <Link href="/admin" className="flex items-center gap-2 px-4 py-2 text-sm text-purple-600 font-medium hover:bg-purple-50" onClick={() => setOpen(false)}>Quản trị</Link>
              )}
              <div className="border-t border-slate-100 mt-1 pt-1">
                <Link href="/dang-xuat" className="flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50" onClick={() => setOpen(false)}>Đăng xuất</Link>
              </div>
            </nav>
          </div>
        </>
      )}
    </div>
  );
}

// ---- Mobile Menu ----

function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const { profile } = useAuth();

  useEffect(() => { onClose(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  return (
    <div className="border-t border-slate-100 bg-white lg:hidden" id="mobile-menu" role="navigation" aria-label="Menu di động">
      <div className="max-w-7xl mx-auto px-4 py-4 space-y-1">
        <Link href="/san-pham" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Sản phẩm</Link>
        <Link href="/video" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>
          <VideoIcon /> Video Shopping
        </Link>
        <Link href="/ai" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-indigo-700 hover:bg-indigo-50" onClick={onClose}>
          <SparkleIcon /> Trợ lý AI
        </Link>
        <Link href="/so-sanh" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>So sánh sản phẩm</Link>
        <Link href="/ngan-sach" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Kiểm soát ngân sách</Link>
        <Link href="/intent-pilot" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Lập kế hoạch mua sắm</Link>
        <Link href="/ai-lab" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Phòng thí nghiệm AI</Link>
        <div className="border-t border-slate-100 pt-2 mt-2 space-y-1">
          <Link href="/gio-hang" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Giỏ hàng</Link>
          <Link href="/don-hang" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Đơn hàng</Link>
          {!profile && (
            <div className="grid grid-cols-2 gap-2 pt-2 sm:hidden">
              <Link href="/dang-nhap" onClick={onClose} className="flex items-center justify-center min-h-11 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700">
                Đăng nhập
              </Link>
              <Link href="/dang-ky" onClick={onClose} className="flex items-center justify-center min-h-11 rounded-xl bg-indigo-600 text-sm font-semibold text-white">
                Đăng ký
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- Main Header ----

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const cartCount = useLiveCartCount();

  // Hide full header on portal pages (seller/admin use their own sidebar)
  const isPortal = pathname.startsWith('/seller') || pathname.startsWith('/admin');

  if (isPortal) {
    return (
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex items-center justify-between max-w-7xl px-4 py-3 lg:px-8">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <LogoMark />
            <span className="text-lg font-black tracking-tight whitespace-nowrap">
              SmartShop<span className="text-indigo-600">AI</span>
            </span>
          </Link>
          <Link href="/" className="text-sm text-slate-500 hover:text-slate-700 transition whitespace-nowrap">← Về trang chính</Link>
        </div>
      </header>
    );
  }

  return (
    <>
      {DEMO_MODE && (
        <div className="demo-banner" role="status">
          Chế độ Demo — Dữ liệu mô phỏng · SmartShop AI
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-3 sm:px-4 lg:px-8">
          <div className="flex items-center gap-2 sm:gap-3 py-2.5 min-w-0">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="SmartShop AI — Trang chủ">
              <LogoMark />
              <span className="text-lg sm:text-xl font-black tracking-tight whitespace-nowrap">
                SmartShop<span className="text-indigo-600">AI</span>
              </span>
            </Link>

            {/* Search (desktop/tablet) */}
            <div className="hidden md:flex flex-1 min-w-44 max-w-md xl:max-w-lg">
              <Suspense fallback={<div className="h-10 w-full rounded-xl bg-slate-100" />}>
                <SearchBar className="w-full" />
              </Suspense>
            </div>

            {/* Nav links (desktop — strictly 4 concise single-line items) */}
            <nav className="hidden lg:flex items-center gap-1 ml-auto shrink-0" aria-label="Điều hướng chính">
              <Link
                href="/san-pham"
                className={`px-2.5 py-2 text-sm font-medium rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname.startsWith('/san-pham')
                    ? 'text-indigo-700 bg-indigo-50'
                    : 'text-slate-600 hover:text-indigo-600 hover:bg-indigo-50'
                }`}
              >
                Sản phẩm
              </Link>
              <Link
                href="/video"
                className={`flex items-center gap-1.5 px-2.5 py-2 text-sm font-medium rounded-lg transition whitespace-nowrap shrink-0 ${
                  pathname.startsWith('/video')
                    ? 'text-indigo-700 bg-indigo-50'
                    : 'text-slate-600 hover:text-indigo-600 hover:bg-indigo-50'
                }`}
              >
                <VideoIcon /> Video
              </Link>
              <Link
                href="/ai"
                className="flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition whitespace-nowrap shrink-0"
              >
                <SparkleIcon /> Trợ lý AI
              </Link>
              <ToolsDropdown />
            </nav>

            {/* Right actions */}
            <div className="flex items-center gap-1 sm:gap-1.5 ml-auto lg:ml-1 shrink-0">
              {/* Cart */}
              <Link
                href="/gio-hang"
                aria-label={cartCount > 0 ? `Giỏ hàng (${cartCount} sản phẩm)` : 'Giỏ hàng'}
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl text-slate-600 hover:bg-slate-100 transition shrink-0"
              >
                <CartIcon count={cartCount} />
              </Link>

              {/* User */}
              <UserMenu />

              {/* Mobile hamburger (always fits inside 360px!) */}
              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                aria-expanded={mobileOpen}
                aria-controls="mobile-menu"
                aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl text-slate-700 hover:bg-slate-100 transition shrink-0"
              >
                <HamburgerIcon open={mobileOpen} />
              </button>
            </div>
          </div>

          {/* Search (mobile) */}
          <div className="pb-2.5 md:hidden">
            <Suspense fallback={<div className="h-10 w-full rounded-xl bg-slate-100" />}>
              <SearchBar className="w-full" />
            </Suspense>
          </div>
        </div>

        <MobileMenu open={mobileOpen} onClose={() => setMobileOpen(false)} />
      </header>
    </>
  );
}

// ---- Logo Mark ----

function LogoMark() {
  return (
    <span className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shrink-0" aria-hidden="true">
      <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor" viewBox="0 0 24 24">
        <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z" />
      </svg>
    </span>
  );
}
