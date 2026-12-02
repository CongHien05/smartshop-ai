'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Button, Spinner, EmptyState, ErrorState } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { mockApi } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import type { AiAnswer } from '@/lib/types';
import RecommendedProducts from '@/components/video/RecommendedProducts';
import { toggleComparisonProduct } from '@/lib/recommendation-demo-engine';
import { getEvidenceForProduct, formatTimestampMmSs } from '@/lib/v3-fixtures';

const SUGGESTED_QUERIES = [
  'Tai nghe dưới 500k',
  'Áo thun đi làm phong cách',
  'Điện thoại tầm trung pin khỏe',
  'Giày thể thao nữ đẹp',
  'Bàn phím cơ gaming',
  'Kem dưỡng ẩm ban đêm',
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
      const res = await mockApi.postAiChat(q);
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
        content: 'Đã có lỗi xảy ra. Vui lòng thử lại.',
        error: true,
      };
      setMessages((prev) => [...prev, errMsg]);
      showToast('Không thể kết nối AI. Thử lại sau.', 'error');
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(input);
    }
  };

  const handleRetry = (content: string) => {
    setMessages((prev) => prev.slice(0, -1));
    handleSubmit(content);
  };

  return (
    <div className="flex flex-col min-h-screen bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-8 flex flex-col gap-6">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-700 text-sm font-medium px-4 py-1.5 rounded-full mb-4">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.344.346a3.001 3.001 0 00-.868 2.122V18a2 2 0 11-4 0v-.232a3.001 3.001 0 00-.868-2.122l-.344-.346z" />
            </svg>
            Chế độ Demo — Dữ liệu mẫu
          </div>
          <h1 className="text-3xl font-bold text-[var(--color-text)] mb-2">
            Trợ Lý Mua Sắm AI
          </h1>
          <p className="text-[var(--color-muted)] max-w-lg mx-auto">
            Hỏi AI để tìm sản phẩm phù hợp nhất với nhu cầu của bạn. AI sẽ gợi ý dựa trên mô tả của bạn.
          </p>
        </div>

        {/* Personalized Video-to-Shop Recommendations */}
        <RecommendedProducts
          limit={4}
          variant="ai-page"
          title="Sản phẩm dành cho bạn (từ Video đã xem)"
        />

        {/* V3 Decision Tools Quick Links */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/so-sanh"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 hover:shadow-sm transition"
          >
            <svg className="w-3.5 h-3.5 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            So sánh thông minh
          </Link>
          <Link
            href="/ngan-sach"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 hover:shadow-sm transition"
          >
            <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Budget Guardian
          </Link>
          <Link
            href="/ai-lab"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 hover:shadow-sm transition"
          >
            <svg className="w-3.5 h-3.5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
            </svg>
            AI Evaluation Lab
          </Link>
        </div>

        {/* Chat area */}
        <div className="flex-1 flex flex-col gap-4 min-h-[400px]">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-6 py-8">
              <div className="w-16 h-16 bg-indigo-100 rounded-2xl flex items-center justify-center">
                <svg className="w-8 h-8 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </div>
              <p className="text-[var(--color-muted)] text-center text-sm">
                Thử hỏi một trong những câu gợi ý bên dưới!
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {SUGGESTED_QUERIES.map((q) => (
                  <button
                    key={q}
                    onClick={() => handleSubmit(q)}
                    className="px-4 py-2 bg-white border border-gray-200 rounded-full text-sm text-[var(--color-text)] hover:border-indigo-400 hover:text-indigo-600 transition-colors shadow-sm"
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
                      <div className="max-w-[80%] bg-indigo-600 text-white rounded-2xl rounded-br-sm px-4 py-3 text-sm leading-relaxed">
                        {msg.content}
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-100 flex-shrink-0 flex items-center justify-center mt-1">
                        <svg className="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.344.346a3.001 3.001 0 00-.868 2.122V18a2 2 0 11-4 0v-.232a3.001 3.001 0 00-.868-2.122l-.344-.346z" />
                        </svg>
                      </div>
                      <div className="flex-1">
                        {msg.error ? (
                          <div className="bg-red-50 border border-red-200 rounded-2xl rounded-tl-sm px-4 py-3">
                            <p className="text-red-700 text-sm mb-2">{msg.content}</p>
                            {idx > 0 && messages[idx - 1]?.role === 'user' && (
                              <button
                                onClick={() => handleRetry(messages[idx - 1].content)}
                                className="text-xs text-red-600 underline hover:no-underline"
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
                                      Sản phẩm gợi ý
                                    </p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                      {msg.answer.products.map((p) => (
                                        <AiProductCard key={p.id} product={p} />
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
                  <div className="w-8 h-8 rounded-full bg-indigo-100 flex-shrink-0 flex items-center justify-center">
                    <svg className="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.344.346a3.001 3.001 0 00-.868-2.122l-.344-.346z" />
                    </svg>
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

        {/* Input area */}
        <div className="sticky bottom-4">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-lg p-3">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, 1000))}
              onKeyDown={handleKeyDown}
              placeholder="Hỏi AI: 'Tôi cần tai nghe gaming dưới 1 triệu'..."
              rows={2}
              disabled={loading}
              className="w-full resize-none text-sm text-[var(--color-text)] placeholder-[var(--color-muted)] focus:outline-none disabled:opacity-60"
            />
            <div className="flex items-center justify-between mt-2">
              <span className="text-xs text-[var(--color-muted)]">
                {input.length}/1000 · Enter để gửi
              </span>
              <Button
                onClick={() => handleSubmit(input)}
                disabled={!input.trim() || loading}
                loading={loading}
                size="sm"
              >
                <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
                Gửi
              </Button>
            </div>
          </div>
          <p className="text-center text-xs text-[var(--color-muted)] mt-2">
            🔬 Chế độ Demo — Phản hồi từ dữ liệu mẫu, không phải AI thực
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}

function AiProductCard({ product }: { product: import('@/lib/types').AiProduct }) {
  const { addToast } = useToast();
  const href = product.product_path.startsWith('/') ? product.product_path : `/san-pham/${product.id}`;
  const evidence = getEvidenceForProduct(product.id);
  const firstEv = evidence[0];

  return (
    <div className="flex flex-col gap-2 p-3 bg-gray-50 rounded-xl border border-gray-100 hover:border-indigo-200 transition-colors">
      <Link href={href} className="flex gap-3 hover:opacity-90">
        <div className="w-14 h-14 rounded-lg bg-indigo-100 flex items-center justify-center flex-shrink-0 overflow-hidden">
          <span className="text-xl font-bold text-indigo-400">
            {product.name.charAt(0)}
          </span>
        </div>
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
