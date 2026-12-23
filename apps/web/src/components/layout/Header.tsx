"use client";

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DEMO_MODE } from '@/lib/mocks';
import { useAuth } from '@/components/auth/AuthProvider';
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
    <span className="relative">
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
      {count && count > 0 ? (
        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
          {count > 9 ? '9+' : count}
        </span>
      ) : null}
    </span>
  );
}

function VideoIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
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

// ---- Search Bar ----

function SearchBar({ className = '' }: { className?: string }) {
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
      <div className="flex w-full items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-200">
        <label htmlFor="main-search" className="sr-only">Tìm kiếm sản phẩm</label>
        <div className="pl-4 text-slate-400">
          <SearchIcon />
        </div>
        <input
          id="main-search"
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Bạn đang tìm kiếm sản phẩm gì?"
          className="min-w-0 flex-1 bg-transparent py-2.5 px-3 text-sm text-slate-900 placeholder-slate-400 outline-none"
          autoComplete="off"
        />
        <button
          type="submit"
          className="shrink-0 m-1 px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition"
        >
          Tìm
        </button>
      </div>
    </form>
  );
}

// ---- User Menu ----

function UserMenu() {
  const [open, setOpen] = useState(false);
  const { profile, status } = useAuth();

  if (status === 'loading') {
    return (
      <div
        className="h-8 w-24 rounded-xl bg-slate-100 animate-pulse"
        aria-label="Đang kiểm tra phiên đăng nhập"
      />
    );
  }

  if (!profile) {
    return (
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <Link href="/dang-nhap" className="whitespace-nowrap text-xs sm:text-sm font-medium text-slate-700 hover:text-indigo-600 transition px-1 sm:px-2 py-1.5">
          Đăng nhập
        </Link>
        <Link href="/dang-ky" className="hidden sm:inline-flex items-center rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition shadow-sm">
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
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-haspopup="true"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-slate-100 transition"
        aria-label={`Tài khoản: ${profile.display_name ?? 'Người dùng'}`}
      >
        <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
          {initials}
        </span>
        <span className="hidden lg:block text-sm font-medium text-slate-700 max-w-24 truncate">
          {profile.display_name ?? 'Tài khoản'}
        </span>
        <svg className="w-3.5 h-3.5 text-slate-400 hidden lg:block" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute right-0 top-full mt-1.5 w-52 rounded-2xl bg-white border border-slate-100 shadow-xl z-20 py-1.5">
            <div className="px-4 py-2.5 border-b border-slate-100">
              <p className="text-sm font-semibold text-slate-900 truncate">{profile.display_name}</p>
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
                <Link href="/seller" className="flex items-center gap-2 px-4 py-2 text-sm text-indigo-600 font-medium hover:bg-indigo-50" onClick={() => setOpen(false)}>Trung tâm người bán</Link>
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

  useEffect(() => { onClose(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  return (
    <div className="border-t border-slate-100 bg-white 2xl:hidden" id="mobile-menu" role="navigation" aria-label="Menu di động">
      <div className="max-w-7xl mx-auto px-4 py-4 space-y-1">
        <Link href="/san-pham" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Sản phẩm</Link>
        <Link href="/video" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>
          <VideoIcon /> Mua sắm qua video
        </Link>
        <Link href="/ai" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-indigo-700 hover:bg-indigo-50" onClick={onClose}>
          <SparkleIcon /> Trợ lý mua sắm AI
        </Link>
        <Link href="/so-sanh" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>So sánh sản phẩm</Link>
        <Link href="/intent-pilot" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Lập kế hoạch mua sắm</Link>
        <Link href="/ngan-sach" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Quản lý ngân sách</Link>
        <Link href="/ai-lab" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Phòng thí nghiệm AI</Link>
        <div className="border-t border-slate-100 pt-2 mt-2 space-y-1">
          <Link href="/gio-hang" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Giỏ hàng</Link>
          <Link href="/don-hang" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100" onClick={onClose}>Đơn hàng</Link>
        </div>
      </div>
    </div>
  );
}

function ToolsMenu() {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const items = [
    { href: '/so-sanh', label: 'So sánh sản phẩm' },
    { href: '/intent-pilot', label: 'Lập kế hoạch mua sắm' },
    { href: '/ngan-sach', label: 'Quản lý ngân sách' },
    { href: '/ai-lab', label: 'Phòng thí nghiệm AI' },
  ];
  const active = items.some((item) => pathname.startsWith(item.href));

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex items-center gap-1 whitespace-nowrap px-3 py-2 text-sm font-medium rounded-lg transition ${
          active || open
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
        <div
          role="menu"
          className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5 z-50"
        >
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={`block px-3.5 py-2 text-sm transition ${
                pathname.startsWith(item.href)
                  ? 'bg-indigo-50 text-indigo-700 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50 hover:text-indigo-600'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- Main Header ----

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  // Hide full header on portal pages (seller/admin use their own sidebar)
  const isPortal = pathname.startsWith('/seller') || pathname.startsWith('/admin');

  if (isPortal) {
    // Minimal portal header
    return (
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex items-center justify-between max-w-7xl px-4 py-3 lg:px-8">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <LogoMark />
            <span className="text-lg font-black tracking-tight">
              SmartShop<span className="text-indigo-600">AI</span>
            </span>
          </Link>
          <Link href="/" className="text-sm text-slate-500 hover:text-slate-700 transition">← Về trang chính</Link>
        </div>
      </header>
    );
  }

  return (
    <>
      {DEMO_MODE && (
        <div className="demo-banner" role="status">
          ✨ Chế độ thử nghiệm — Dữ liệu mô phỏng · SmartShop AI
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl 2xl:max-w-[1600px] px-4 lg:px-8">
          <div className="flex items-center gap-2 sm:gap-4 py-3">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="SmartShop AI — Trang chủ">
              <LogoMark />
              <span className="text-lg sm:text-xl font-black tracking-tight">
                SmartShop<span className="text-indigo-600">AI</span>
              </span>
            </Link>

            {/* Search (desktop) */}
            <div className="hidden md:flex flex-1 min-w-[180px] max-w-md lg:max-w-lg">
              <Suspense fallback={<div className="h-10 w-full rounded-xl bg-slate-100" />}>
                <SearchBar className="w-full" />
              </Suspense>
            </div>

            {/* Nav links (desktop) */}
            <nav className="hidden lg:flex items-center gap-1 ml-auto shrink-0" aria-label="Điều hướng chính">
              <Link href="/san-pham" className="whitespace-nowrap px-3 py-2 text-sm font-medium text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition">
                Sản phẩm
              </Link>
              <Link href="/video" className="whitespace-nowrap flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition">
                <VideoIcon /> Video
              </Link>
              <Link href="/ai" className="whitespace-nowrap flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition">
                <SparkleIcon /> AI
              </Link>
              <ToolsMenu />
            </nav>

            {/* Right actions */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2 ml-auto lg:ml-2">
              {/* Cart */}
              <Link href="/gio-hang" aria-label="Giỏ hàng" className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition">
                <CartIcon />
              </Link>

              {/* User */}
              <UserMenu />

              {/* Mobile hamburger */}
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                aria-expanded={mobileOpen}
                aria-controls="mobile-menu"
                aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
                className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition"
              >
                <HamburgerIcon open={mobileOpen} />
              </button>
            </div>
          </div>

          {/* Search (mobile) */}
          <div className="pb-3 md:hidden">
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
    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shrink-0" aria-hidden="true">
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
        <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z" />
      </svg>
    </span>
  );
}
