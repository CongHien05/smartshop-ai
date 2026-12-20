'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button, Dialog } from '@/components/ui';
import { commerceApi, type AdminReview, type ProductReview, type ReviewPage, reviewPagePath } from '@/lib/api/commerce';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import type { Page } from '@/lib/types';
import { formatDateTime } from '@/lib/utils';

function ReviewList<T extends ProductReview>({ path, renderExtra, renderSummary }: {
  path: string;
  renderExtra?: (review: T) => React.ReactNode;
  renderSummary?: (page: Page<T>) => React.ReactNode;
}) {
  const initial = useBusinessQuery<Page<T>>(path);
  const [pages, setPages] = useState<Page<T>[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  if (initial.error) return <p role="alert">{initial.error}</p>;
  if (!initial.data) return <p role="status">Đang tải đánh giá…</p>;

  const items = [initial.data, ...pages].flatMap((page) => page.items);
  const cursor = (pages.at(-1) ?? initial.data).next_cursor;
  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setError('');
    try {
      setPages([...pages, await commerceApi.getMoreReviews<T>(path, cursor)]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể tải thêm đánh giá.');
    } finally { setLoading(false); }
  }
  return (
    <div className="space-y-3">
      {renderSummary?.(pages.at(-1) ?? initial.data)}
      {items.length === 0 && <p className="text-sm text-slate-500">Chưa có đánh giá.</p>}
      <ul className="divide-y divide-slate-100">
        {items.map((review) => (
          <li key={review.id} className="space-y-2 py-3">
            <p className="text-sm font-semibold">{review.stars}/5 sao · {formatDateTime(review.created_at)}</p>
            <p className="wrap-anywhere whitespace-pre-wrap text-sm">{review.body}</p>
            {renderExtra?.(review)}
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
      {cursor && <Button variant="outline" loading={loading} onClick={loadMore}>Xem thêm</Button>}
    </div>
  );
}

export function ProductReviews({ productId }: { productId: string }) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision((previous) => previous + 1);
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  return (
    <section className="mt-8 rounded-2xl border border-slate-100 bg-white p-5" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading" className="mb-3 text-lg font-bold">Đánh giá sản phẩm</h2>
      <ReviewList key={productId + ':' + revision} path={reviewPagePath(productId)}
        renderSummary={(page) => {
          const { count, average_rating } = (page as ReviewPage).summary;
          return average_rating === null ? null : <p>{average_rating.toLocaleString('vi-VN')}/5 · {count} đánh giá</p>;
        }}
      />
      <Button className="mt-3" size="sm" variant="ghost" onClick={() => setRevision(revision + 1)}>Làm mới</Button>
    </section>
  );
}

export function OrderReviewForm({ orderId, productId, productName }: {
  orderId: string; productId: string; productName: string;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [stars, setStars] = useState(5);
  const [body, setBody] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await commerceApi.createReview(productId, { order_id: orderId, stars, body });
      setSaved(true);
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể gửi đánh giá.');
    } finally { setLoading(false); }
  }
  return (
    <>
      {saved ? <p role="status">Đã gửi. <Link className="underline" href={`/san-pham/${productId}#reviews-heading`}>Xem đánh giá</Link></p>
        : <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Viết đánh giá</Button>}
      <Dialog open={open} onClose={() => { if (!loading) setOpen(false); }} title={`Đánh giá ${productName}`}>
        <form onSubmit={submit} className="space-y-3">
          <label className="block">Số sao
            <select className="ml-3 rounded-lg border p-2" value={stars} onChange={(event) => setStars(Number(event.target.value))}>
              {[5, 4, 3, 2, 1].map((star) => <option key={star} value={star}>{star}</option>)}
            </select>
          </label>
          <label className="block">Nội dung (1–1.000 ký tự)
            <textarea className="mt-1 block w-full rounded-lg border p-2" rows={4} required value={body} onChange={(event) => setBody(event.target.value)} />
          </label>
          {error && <p role="alert">{error}</p>}
          <Button type="submit" loading={loading}>Gửi đánh giá</Button>
        </form>
      </Dialog>
    </>
  );
}

export function AdminReviews() {
  const [visibility, setVisibility] = useState('visible');
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<string>();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  async function hide() {
    if (!selected || processing) return;
    setProcessing(true);
    setError('');
    try {
      await commerceApi.hideReview(selected);
      setSelected(undefined);
      setRevision((previous) => previous + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể ẩn đánh giá.');
    } finally { setProcessing(false); }
  }
  return (
    <section className="space-y-4 rounded-2xl border bg-white p-5" aria-label="Kiểm duyệt đánh giá">
      <label>Hiển thị
        <select className="ml-2 rounded-lg border p-2" value={visibility} onChange={(event) => setVisibility(event.target.value)}>
          <option value="visible">Đang hiển thị</option>
          <option value="hidden">Đã ẩn</option>
          <option value="all">Tất cả</option>
        </select>
      </label>
      <Button className="ml-2" variant="ghost" size="sm" onClick={() => setRevision(revision + 1)}>Làm mới</Button>
      <ReviewList<AdminReview> key={`${visibility}:${revision}`} path={`/admin/reviews?visibility=${visibility}`}
        renderExtra={(review) => (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link className="underline" href={`/san-pham/${review.product_id}`}>Sản phẩm {review.product_id.slice(-8)}</Link>
            {review.hidden_at ? <span>Đã ẩn</span> :
              <Button variant="outline" size="sm" onClick={() => { setError(''); setSelected(review.id); }}>Ẩn đánh giá</Button>}
          </div>
        )}
      />
      <Dialog open={Boolean(selected)} onClose={() => { if (!processing) setSelected(undefined); }} title="Ẩn đánh giá sản phẩm">
        <p className="mb-4">Đánh giá sẽ được gỡ khỏi danh sách và điểm trung bình công khai.</p>
        {error && <p role="alert">{error}</p>}
        <Button variant="danger" loading={processing} onClick={hide}>Xác nhận ẩn</Button>
      </Dialog>
    </section>
  );
}
