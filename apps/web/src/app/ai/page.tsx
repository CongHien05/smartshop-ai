'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Button, Spinner, EmptyState } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { commerceApi } from '@/lib/api/commerce';
import { useBusinessQuery } from '@/lib/api/use-business-query';
import { DEMO_MODE } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import type { AiAnswer, Page, ProductCard } from '@/lib/types';
import RecommendedProducts from '@/components/video/RecommendedProducts';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { toggleComparisonProduct } from '@/lib/recommendation-demo-engine';
import { getEvidenceForProduct, formatTimestampMmSs } from '@/lib/v3-fixtures';

const SUGGESTED_QUERIES = [
  'Tìm sản phẩm trang trí dưới 200k',
  'Bình gốm hoặc bát trà làm quà tặng',
  'Gương trang trí có sẵn hàng',
  'Sản phẩm thủ công dưới 500k',
  'Gợi ý tranh in đẹp giá tốt',
  'Tìm sản phẩm rẻ nhất đang còn hàng',
];

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  answer?: AiAnswer;
  error?: boolean;
};

export default function AiPage() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { addToast: showToast } = useToast();

  // Read public catalog to enrich AI Chat product cards with real thumbnail URLs when present
  const catalogQuery = useBusinessQuery<Page<ProductCard>>('/products');
  const thumbnailById = useMemo(() => {
    const map: Record<string, string | null> = {};
    for (const item of catalogQuery.data?.items ?? []) {
      map[item.id] = item.thumbnail_url;
    }
    return map;
  }, [catalogQuery.data]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = async (question: string) => {
    if (!question.trim() || loading) return;
    const q = question.trim().slice(0, 1000);

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: q,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await commerceApi.postAiChat(q);
      const answer = 'data' in res ? res.data : null;
      const assistantMsg: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: answer?.message ?? 'Không có phản hồi.',
        answer: answer ?? undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      const errMsg: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Đã có lỗi xảy ra khi kết nối trợ lý AI. Vui lòng thử lại.',
        error: true,
      };
      setMessages((prev) => [...prev, errMsg]);
      showToast('Không thể kết nối AI. Vui lòng thử lại sau.', 'error');
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit(input);
    }
  };

  const handleRetry = (content: string) => {
    setMessages((prev) => prev.slice(0, -1));
    void handleSubmit(content);
  };

  return (
    <div className="flex flex-col min-h-screen bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-8 flex flex-col gap-6">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-700 text-xs font-semibold px-3.5 py-1.5 rounded-full mb-3">
            Trợ lý mua sắm AI · Gợi ý theo danh mục thực tế
          </div>
          <h1 className="text-3xl font-black text-[var(--color-text)] mb-2">
            Trợ Lý Mua Sắm AI
          </h1>
          <p className="text-sm text-[var(--color-muted)] max-w-lg mx-auto">
            Mô tả nhu cầu hoặc mức giá mong muốn, hệ thống sẽ đối chiếu trực tiếp với danh mục sản phẩm hiện có.
          </p>
        </div>

        <RecommendedProducts
          limit={4}
          variant="ai-page"
          title="Gợi ý dành cho bạn"
        />

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/so-sanh"
            className="inline-flex min-h-9 items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
          >
            So sánh sản phẩm
          </Link>
          <Link
            href="/ngan-sach"
            className="inline-flex min-h-9 items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
          >
            Kiểm soát ngân sách
          </Link>
          <Link
            href="/intent-pilot"
            className="inline-flex min-h-9 items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
          >
            Lập kế hoạch mua sắm
          </Link>
          <Link
            href="/ai-lab"
            className="inline-flex min-h-9 items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
          >
            Phòng thí nghiệm AI
          </Link>
        </div>

        <div className="flex-1 flex flex-col gap-4 min-h-[360px]">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-5 py-6">
              <p className="text-[var(--color-muted)] text-center text-sm">
                Chọn nhanh một câu hỏi gợi ý hoặc nhập nhu cầu của bạn bên dưới:
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {SUGGESTED_QUERIES.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSubmit(q)}
                    className="min-h-10 px-4 py-2 bg-white border border-gray-200 rounded-full text-xs sm:text-sm text-[var(--color-text)] hover:border-indigo-400 hover:text-indigo-600 transition-colors shadow-xs"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {messages.map((msg, idx) => (
                <div key={msg.id}>
                  {msg.role === 'user' ? (
                    <div className="flex justify-end">
                      <div className="max-w-[82%] bg-indigo-600 text-white rounded-2xl rounded-br-sm px-4 py-3 text-sm leading-relaxed">
                        {msg.content}
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-100 flex-shrink-0 flex items-center justify-center mt-1 text-indigo-700 text-xs font-black">
                        AI
                      </div>
                      <div className="flex-1 min-w-0">
                        {msg.error ? (
                          <div className="bg-red-50 border border-red-200 rounded-2xl rounded-tl-sm px-4 py-3">
                            <p className="text-red-700 text-sm mb-2">{msg.content}</p>
                            {idx > 0 && messages[idx - 1]?.role === 'user' && (
                              <button
                                type="button"
                                onClick={() => handleRetry(messages[idx - 1].content)}
                                className="text-xs font-semibold text-red-700 underline hover:no-underline"
                              >
                                Thử lại
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                            {msg.answer?.status === 'no_match' ? (
                              <EmptyState
                                title="Không tìm thấy sản phẩm phù hợp"
                                description="Thử mô tả lại sản phẩm bạn cần hoặc dùng từ khóa khác."
                                icon={
                                  <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                  </svg>
                                }
                              />
                            ) : (
                              <>
                                <p className="text-sm text-[var(--color-text)] leading-relaxed mb-3">
                                  {msg.content}
                                </p>
                                {msg.answer?.products && msg.answer.products.length > 0 && (
                                  <div className="mt-3">
                                    <p className="text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wide mb-2">
                                      Sản phẩm phù hợp trong danh mục
                                    </p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                      {msg.answer.products.map((p) => (
                                        <AiProductCard
                                          key={p.id}
                                          product={p}
                                          thumbnailUrl={
                                            ('thumbnail_url' in p ? (p as { thumbnail_url?: string | null }).thumbnail_url : undefined) ??
                                            thumbnailById[p.id] ??
                                            null
                                          }
                                        />
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 flex-shrink-0 flex items-center justify-center text-indigo-700 text-xs font-black">
                    AI
                  </div>
                  <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm flex items-center gap-2">
                    <Spinner size="sm" />
                    <span className="text-sm text-[var(--color-muted)]">AI đang phân tích...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <div className="sticky bottom-4">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-lg p-3">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, 1000))}
              onKeyDown={handleKeyDown}
              placeholder="Hỏi AI: 'Tìm gương trang trí dưới 150k'..."
              rows={2}
              disabled={loading}
              className="w-full resize-none text-sm text-[var(--color-text)] placeholder-[var(--color-muted)] focus:outline-none disabled:opacity-60"
            />
            <div className="flex items-center justify-between mt-2">
              <span className="text-xs text-[var(--color-muted)]">
                {input.length}/1000 · Enter để gửi
              </span>
              <Button
                onClick={() => void handleSubmit(input)}
                disabled={!input.trim() || loading}
                loading={loading}
                size="sm"
              >
                Gửi
              </Button>
            </div>
          </div>
          <p className="text-center text-xs text-[var(--color-muted)] mt-2">
            Kết quả được đối chiếu trực tiếp từ danh mục sản phẩm hiện có.
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}

function AiProductCard({
  product,
  thumbnailUrl,
}: {
  product: import('@/lib/types').AiProduct;
  thumbnailUrl: string | null;
}) {
  const { addToast } = useToast();
  const href = '/san-pham/' + encodeURIComponent(product.id);
  const evidence = DEMO_MODE ? getEvidenceForProduct(product.id) : [];
  const firstEv = evidence[0];

  return (
    <div className="flex flex-col gap-2 p-3 bg-gray-50 rounded-xl border border-gray-100 hover:border-indigo-200 transition-colors">
      <Link href={href} className="flex gap-3 hover:opacity-90">
        <ProductThumbnail
          src={thumbnailUrl}
          alt={product.name}
          className="w-14 h-14 rounded-lg flex-shrink-0 border border-slate-200/70"
          fallbackTextClassName="text-lg"
        />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-[var(--color-text)] line-clamp-2 leading-tight">
            {product.name}
          </p>
          <p className="text-sm font-bold text-indigo-600 mt-1">
            {formatVND(product.price_amount)}
          </p>
          <span className={`inline-block text-xs mt-0.5 ${product.in_stock ? 'text-green-600' : 'text-gray-400'}`}>
            {product.in_stock ? 'Còn hàng' : 'Hết hàng'}
          </span>
        </div>
      </Link>

      <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-gray-200/70">
        <button
          type="button"
          onClick={() => {
            const res = toggleComparisonProduct(product.id);
            if (res.limitReached) {
              addToast('Đã đạt tối đa 4 sản phẩm so sánh.', 'warning');
            } else {
              addToast(
                res.added
                  ? `Đã thêm "${product.name}" vào So sánh.`
                  : `Đã bỏ "${product.name}" khỏi So sánh.`,
                'info'
              );
            }
          }}
          className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-[11px] font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
        >
          + So sánh
        </button>
        {firstEv && (
          <Link
            href={`/video/${firstEv.videoId}?t=${firstEv.timestampSeconds}`}
            className="px-2.5 py-1 rounded-lg bg-indigo-50 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition"
          >
            Video {formatTimestampMmSs(firstEv.timestampSeconds)}
          </Link>
        )}
      </div>
    </div>
  );
}
