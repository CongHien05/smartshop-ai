import React from 'react';
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ui/Toast';
import { WebCommerceProvider } from '@/components/providers/WebCommerceProvider';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'SmartShop AI — Mua sắm thông minh',
    template: '%s · SmartShop AI',
  },
  description: 'Nền tảng mua sắm thông minh tích hợp video ngắn và trợ lý AI. Khám phá sản phẩm, xem video và nhận tư vấn cá nhân hóa.',
  keywords: ['mua sắm', 'video shopping', 'AI', 'thương mại điện tử', 'SmartShop'],
  authors: [{ name: 'SmartShop AI Team' }],
  robots: 'index, follow',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="vi"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F8FAFC] text-slate-900">
        <ToastProvider>
          <WebCommerceProvider>
            {children}
          </WebCommerceProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
