import React from 'react';
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ui/Toast';
import { WebCommerceProvider } from '@/components/providers/WebCommerceProvider';
import { WebNoelProvider } from '@/components/providers/WebNoelProvider';
import { WebPulseProvider } from '@/components/providers/WebPulseProvider';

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
  description:
    'Nền tảng mua sắm thông minh tích hợp video ngắn và trợ lý AI. Khám phá sản phẩm, xem video và chọn quà tinh tế.',
  keywords: ['mua sắm', 'video shopping', 'AI', 'thương mại điện tử', 'SmartShop', 'quà tặng Giáng sinh'],
  authors: [{ name: 'SmartShop AI Team' }],
  robots: 'index, follow',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="vi"
      data-theme="noel"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
        <ToastProvider>
          <WebCommerceProvider>
            <WebNoelProvider>
              <WebPulseProvider>{children}</WebPulseProvider>
            </WebNoelProvider>
          </WebCommerceProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
