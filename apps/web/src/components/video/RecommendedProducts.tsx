'use client';

import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import type { ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';
import ProductThumbnail from '@/components/ui/ProductThumbnail';

interface Recommendations {
  items: ProductCard[];
  strategy: 'content' | 'popularity' | 'recent';
  personalized: boolean;
  fallback_reason?: string | null;
}

export default function RecommendedProducts({
  limit = 4,
  variant = 'panel',
  title = 'Sản phẩm dành cho bạn',
}: { limit?: number; variant?: 'panel' | 'compact' | 'ai-page'; title?: string }) {
  const { profile, status } = useAuth();
  const buyer = Boolean(profile?.roles.includes('customer') || profile?.roles.includes('seller'));
  const result = useBusinessQuery<Recommendations>(
    status === 'authenticated' && buyer ? '/recommendations?limit=' + limit : null
  );
  const dark = variant !== 'ai-page';

  const strategyLabel = (s: Recommendations['strategy'], personalized: boolean) => {
    const base =
      s === 'content'
        ? 'Gợi ý theo nội dung tương tự'
        : s === 'popularity'
        ? 'Sản phẩm phổ biến trên sàn'
        : 'Sản phẩm mới cập nhật';
    return personalized ? `${base} · Cá nhân hóa` : base;
  };

  return (
    <section
      className={
        dark
          ? 'rounded-2xl bg-slate-900/90 border border-white/10 p-4 text-white'
          : 'rounded-2xl bg-white border border-slate-200 p-5 text-slate-900'
      }
    >
      <h3 className="text-sm font-bold mb-2">{title}</h3>
      {status === 'guest' && (
        <Link href="/dang-nhap" className="underline text-sm">
          Đăng nhập để xem gợi ý
        </Link>
      )}
      {result.loading && <p role="status" className="text-xs opacity-70">Đang tải gợi ý…</p>}
      {result.error && (
        <div role="alert" className="text-xs space-y-2">
          <p className={dark ? 'text-rose-300' : 'text-red-600'}>{result.error}</p>
          <button
            type="button"
            onClick={result.retry}
            className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-semibold"
          >
            Thử lại
          </button>
        </div>
      )}
      {result.data && (
        <>
          <p className={`text-xs mb-3 ${dark ? 'text-white/70' : 'text-slate-500'}`}>
            {strategyLabel(result.data.strategy, result.data.personalized)}
          </p>
          {result.data.items.length === 0 && (
            <p className="text-sm opacity-75">Chưa có sản phẩm phù hợp.</p>
          )}
          <ul className="grid gap-2.5">
            {result.data.items.map(item => (
              <li key={item.id}>
                <Link
                  className={`flex min-h-14 items-center gap-3 rounded-xl border p-2 text-sm transition ${
                    dark
                      ? 'border-white/10 hover:bg-white/10'
                      : 'border-slate-100 hover:border-indigo-200 hover:bg-slate-50'
                  }`}
                  href={'/san-pham/' + item.id}
                >
                  <ProductThumbnail
                    src={item.thumbnail_url}
                    alt={item.name}
                    className="w-11 h-11 rounded-lg shrink-0"
                    fallbackTextClassName="text-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium line-clamp-1">{item.name}</p>
                    <p className={`text-xs font-bold mt-0.5 ${dark ? 'text-indigo-300' : 'text-indigo-600'}`}>
                      {formatVND(item.price_amount)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
