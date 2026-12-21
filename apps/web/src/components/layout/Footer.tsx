import React from 'react';
import Link from 'next/link';
import { DEMO_MODE } from '@/lib/mocks';

export default function Footer() {
  const currentYear = 2026;

  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
          {/* Brand */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shrink-0" aria-hidden="true">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z" />
                </svg>
              </span>
              <span className="text-xl font-black tracking-tight text-slate-900">
                SmartShop<span className="text-indigo-600">AI</span>
              </span>
            </div>
            <p className="mt-4 text-sm text-slate-500 leading-6 max-w-xs">
              Nền tảng mua sắm tích hợp video ngắn 9:16 và trợ lý AI minh bạch. Khám phá sản phẩm thật, xem video trực quan và so sánh trước khi mua.
            </p>
            {DEMO_MODE && (
              <div className="mt-4 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 border border-amber-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" aria-hidden="true" />
                  Chế độ Demo
                </span>
              </div>
            )}
          </div>

          {/* Links — strictly live valid routes (no dead mock category slugs) */}
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-4">Khám phá</h3>
            <ul className="space-y-3 text-sm text-slate-500">
              <li><Link href="/san-pham" className="hover:text-indigo-600 transition">Tất cả sản phẩm</Link></li>
              <li><Link href="/video" className="hover:text-indigo-600 transition">Video Shopping</Link></li>
              <li><Link href="/so-sanh" className="hover:text-indigo-600 transition">So sánh sản phẩm</Link></li>
              <li><Link href="/ngan-sach" className="hover:text-indigo-600 transition">Kiểm soát ngân sách</Link></li>
              <li><Link href="/ai-lab" className="hover:text-indigo-600 transition">Phòng thí nghiệm AI</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-4">Hỗ trợ mua sắm</h3>
            <ul className="space-y-3 text-sm text-slate-500">
              <li><Link href="/gio-hang" className="hover:text-indigo-600 transition">Giỏ hàng</Link></li>
              <li><Link href="/don-hang" className="hover:text-indigo-600 transition">Theo dõi đơn hàng</Link></li>
              <li><Link href="/dia-chi" className="hover:text-indigo-600 transition">Địa chỉ giao hàng</Link></li>
              <li><Link href="/ai" className="hover:text-indigo-600 transition">Trợ lý AI</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-4">Dành cho Seller</h3>
            <ul className="space-y-3 text-sm text-slate-500">
              <li><Link href="/seller" className="hover:text-indigo-600 transition">Cổng Seller</Link></li>
              <li><Link href="/seller/san-pham" className="hover:text-indigo-600 transition">Quản lý sản phẩm</Link></li>
              <li><Link href="/seller/don-hang" className="hover:text-indigo-600 transition">Quản lý đơn hàng</Link></li>
              <li><Link href="/seller/video" className="hover:text-indigo-600 transition">Quản lý video</Link></li>
            </ul>
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-12 border-t border-slate-100 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>© {currentYear} SmartShop AI — Video &amp; AI Social Commerce.</p>
          <p>Thanh toán trong môi trường thử nghiệm được mô phỏng (COD / không thu tiền thật).</p>
        </div>
      </div>
    </footer>
  );
}
