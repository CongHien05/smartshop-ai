'use client';

import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthProvider';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import type { ProductCard } from '@/lib/types';
import { formatVND } from '@/lib/utils';

interface Recommendations {
  items: ProductCard[];
  strategy: 'content' | 'popularity' | 'recent';
  personalized: boolean;
}

export default function RecommendedProducts({
  limit = 4,
  variant = 'panel',
  title = 'Sản phẩm dành cho bạn',
}: { limit?: number; variant?: 'panel' | 'compact' | 'ai-page'; title?: string }) {
  const { profile, status } = useAuth();
  const buyer = Boolean(profile?.roles.includes('customer'));
  const result = useBusinessQuery<Recommendations>(status === 'authenticated' && buyer ? '/recommendations?limit=' + limit : null);
  const dark = variant !== 'ai-page';

  return (
    <section className={dark ? 'rounded-2xl bg-slate-900/90 border border-white/10 p-4 text-white' : 'rounded-2xl bg-white border border-slate-200 p-5 text-slate-900'}>
      <h3 className="text-sm font-bold mb-2">{title}</h3>
      {status === 'guest' && <Link href="/dang-nhap" className="underline text-sm">Đăng nhập để xem gợi ý</Link>}
      {result.loading && <p role="status">Đang tải gợi ý…</p>}
      {result.error && <p role="alert">{result.error}</p>}
      {result.data && (
        <>
          <p className="text-xs mb-3">
            {result.data.strategy === 'content' ? 'Gợi ý theo nội dung' : result.data.strategy === 'popularity' ? 'Gợi ý phổ biến' : 'Sản phẩm mới'}
            {result.data.personalized ? ' · Cá nhân hóa' : ''}
          </p>
          {result.data.items.length === 0 && <p className="text-sm">Chưa có sản phẩm phù hợp.</p>}
          <ul className="grid gap-2">
            {result.data.items.map(item => (
              <li key={item.id}><Link className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-current/10 px-2 text-sm" href={'/san-pham/' + item.id}>
                <span>{item.name}</span><span>{formatVND(item.price_amount)}</span>
              </Link></li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
