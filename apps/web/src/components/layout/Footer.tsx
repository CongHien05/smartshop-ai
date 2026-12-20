import React from 'react';
import Link from 'next/link';

export default function Footer() {
  const currentYear = 2026;

  return (
    <footer className="mt-16 border-t border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="mx-auto max-w-7xl px-4 py-12 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
          {/* Brand */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white shrink-0"
                aria-hidden="true"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2l2.1 6.4L20.5 10.5l-6.4 2.1L12 19l-2.1-6.4L3.5 10.5l6.4-2.1L12 2z" />
                </svg>
              </span>
              <span className="text-xl font-extrabold tracking-tight text-[var(--color-text)]">
                SmartShop <span className="text-[var(--color-primary)]">AI</span>
              </span>
            </div>
            <p className="mt-4 text-sm text-[var(--color-muted)] leading-6 max-w-xs">
              Nền tảng mua sắm thông minh tích hợp video ngắn, chọn quà theo ngân sách và trợ lý AI.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-surface-tint)] px-3 py-1 text-xs font-medium text-[var(--color-muted)] border border-[var(--color-border)]">
                Chế độ Demo · Dữ liệu mô phỏng
              </span>
            </div>
          </div>

          {/* Links */}
          <div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mb-4">Quà tặng & Mua sắm</h3>
            <ul className="space-y-2.5 text-sm text-[var(--color-muted)]">
              <li><Link href="/qua-tang" className="hover:text-[var(--color-primary)] transition">Tìm quà theo ngân sách</Link></li>
              <li><Link href="/qua-tang/hop-qua" className="hover:text-[var(--color-primary)] transition">Ghép hộp quà</Link></li>
              <li><Link href="/qua-tang/thiep" className="hover:text-[var(--color-primary)] transition">Viết thiệp Giáng sinh</Link></li>
              <li><Link href="/san-pham" className="hover:text-[var(--color-primary)] transition">Tất cả sản phẩm</Link></li>
              <li><Link href="/video" className="hover:text-[var(--color-primary)] transition">Video Shopping</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mb-4">Hỗ trợ</h3>
            <ul className="space-y-2.5 text-sm text-[var(--color-muted)]">
              <li><Link href="/qua-tang/da-luu" className="hover:text-[var(--color-primary)] transition">Sản phẩm đã lưu</Link></li>
              <li><Link href="/gio-hang" className="hover:text-[var(--color-primary)] transition">Giỏ hàng</Link></li>
              <li><Link href="/don-hang" className="hover:text-[var(--color-primary)] transition">Theo dõi đơn hàng</Link></li>
              <li><Link href="/tai-khoan" className="hover:text-[var(--color-primary)] transition">Tài khoản & Giao diện</Link></li>
              <li><Link href="/ai" className="hover:text-[var(--color-primary)] transition">Trợ lý AI</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mb-4">Dành cho Seller</h3>
            <ul className="space-y-2.5 text-sm text-[var(--color-muted)]">
              <li><Link href="/seller" className="hover:text-[var(--color-primary)] transition">Cổng Seller</Link></li>
              <li><Link href="/seller/san-pham" className="hover:text-[var(--color-primary)] transition">Quản lý sản phẩm</Link></li>
              <li><Link href="/seller/don-hang" className="hover:text-[var(--color-primary)] transition">Quản lý đơn hàng</Link></li>
              <li><Link href="/seller/video" className="hover:text-[var(--color-primary)] transition">Quản lý video</Link></li>
            </ul>
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-12 border-t border-[var(--color-border)] pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--color-muted)]">
          <p>© {currentYear} SmartShop AI. Dữ liệu và ảnh minh họa đang chạy trong chế độ Demo.</p>
          <p>SmartShop AI · V7 Christmas Edition</p>
        </div>
      </div>
    </footer>
  );
}
