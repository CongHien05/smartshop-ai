'use client';

import { useState, useRef, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Button, Spinner, EmptyState } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { MOCK_PRODUCTS, mockApi } from '@/lib/mocks';
import { formatVND } from '@/lib/utils';
import { parseVndInteger } from '@/lib/commerce-store';
import type { AiAnswer, AiProduct } from '@/lib/types';
import RecommendedProducts from '@/components/video/RecommendedProducts';
import { getUserPreferences, subscribeRecommendationState } from '@/lib/recommendation-demo-engine';
import { getEvidenceForProduct, formatTimestampMmSs } from '@/lib/v3-fixtures';
import { useWebCommerce } from '@/components/providers/WebCommerceProvider';

const SUGGESTED_QUERIES = [
  'Tai nghe dưới 500k',
  'Áo thun đi làm phong cách',
  'Đồng hồ thông minh',
  'Giày chạy bộ',
  'Đèn bàn học chống cận',
];

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  answer?: AiAnswer;
  error?: boolean;
};

type SimilarMode = 'cheaper' | 'within_budget' | 'similar';

function AiPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const contextProductId = searchParams.get('contextProductId') ?? '';
  const fromVideoId = searchParams.get('fromVideoId') ?? '';
  const prefillQ = searchParams.get('q') ?? '';

  const [input, setInput] = useState(prefillQ);

  useEffect(() => {
    const trimmed = prefillQ.trim();
    if (!trimmed) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setInput(trimmed);
    });
    return () => {
      active = false;
    };
  }, [prefillQ]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [similarMode, setSimilarMode] = useState<SimilarMode>('cheaper');
  const [budgetLimit, setBudgetLimit] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const requestSeqRef = useRef(0);

  const { addToast: showToast } = useToast();
  const { addToCart, compareIds, setCompareIds } = useWebCommerce();

  useEffect(() => {
    const sync = () => setBudgetLimit(getUserPreferences().budgetLimitVnd);
    sync();
    return subscribeRecommendationState(sync);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const originProduct = useMemo(
    () => (contextProductId ? MOCK_PRODUCTS.find((p) => p.id === contextProductId) ?? null : null),
    [contextProductId]
  );

  const similarSuggestions = useMemo(() => {
    if (!originProduct) return [];
    const originPrice = parseVndInteger(originProduct.price_amount);
    return MOCK_PRODUCTS.filter((p) => {
      if (p.id === originProduct.id || p.category_id !== originProduct.category_id || !p.in_stock) {
        return false;
      }
      const price = parseVndInteger(p.price_amount);
      if (similarMode === 'cheaper' && price >= originPrice) return false;
      if (
        budgetLimit !== null &&
        budgetLimit > 0 &&
        (similarMode === 'within_budget' || similarMode === 'cheaper') &&
        price > budgetLimit
      ) {
        return false;
      }
      return true;
    })
      .sort((a, b) => parseVndInteger(a.price_amount) - parseVndInteger(b.price_amount))
      .slice(0, 4)
      .map((p) => {
        const diff = parseVndInteger(p.price_amount) - originPrice;
        return {
          product: p,
          diff,
          diffLabel:
            diff < 0
              ? `Rẻ hơn ${Math.abs(diff).toLocaleString('vi-VN')} ₫`
              : diff > 0
              ? `Cao hơn ${diff.toLocaleString('vi-VN')} ₫`
              : 'Cùng mức giá',
        };
      });
  }, [originProduct, similarMode, budgetLimit]);

  const handleSubmit = async (question: string) => {
    if (!question.trim() || loading) return;
    const q = question.trim().slice(0, 1000);
    requestSeqRef.current += 1;
    const mySeq = requestSeqRef.current;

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
      if (mySeq !== requestSeqRef.current) return;
      const answer = 'data' in res ? res.data : null;
      const assistantMsg: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: answer?.message ?? 'Không có phản hồi.',
        answer: answer ?? undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      if (mySeq !== requestSeqRef.current) return;
      const errMsg: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Đã có lỗi xảy ra. Vui lòng thử lại.',
        error: true,
      };
      setMessages((prev) => [...prev, errMsg]);
      showToast('Không thể kết nối AI. Thử lại sau.', 'error');
    } finally {
      if (mySeq === requestSeqRef.current) {
        setLoading(false);
        setTimeout(() => inputRef.current?.focus(), 100);
      }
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
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-700 text-sm font-medium px-4 py-1.5 rounded-full mb-3">
            Chế độ Demo — Dữ liệu mẫu · POST /ai/chat
          </div>
          <h1 className="text-3xl font-bold text-[var(--color-text)] mb-2">
            Trợ Lý Mua Sắm AI
          </h1>
          <p className="text-[var(--color-muted)] max-w-lg mx-auto text-sm">
            Tìm sản phẩm tương tự trong ngân sách hoặc đặt câu hỏi trực tiếp theo nhu cầu của bạn.
          </p>
        </div>

        {/* Origin Product Context Card (T03) */}
        {originProduct && (
          <section className="rounded-2xl border-2 border-indigo-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-600">
                  Sản phẩm đang tham chiếu (cùng danh mục)
                </p>
                <h2 className="text-base font-bold text-slate-900 mt-0.5">
                  {originProduct.name} — {formatVND(originProduct.price_amount)}
                </h2>
                {budgetLimit && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ngân sách hiện tại: ≤ {formatVND(String(budgetLimit))}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {fromVideoId && (
                  <Link
                    href={`/video?v=${encodeURIComponent(fromVideoId)}`}
                    className="rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
                  >
                    ← Quay lại video
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => router.replace('/ai', { scroll: false })}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
                >
                  Xóa ngữ cảnh
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'cheaper', label: 'Tìm rẻ hơn' },
                  { id: 'within_budget', label: 'Trong ngân sách' },
                  { id: 'similar', label: 'Tất cả cùng danh mục' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSimilarMode(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    similarMode === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {similarSuggestions.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Không có sản phẩm thay thế cùng danh mục khớp chế độ đang chọn.
                </span>
                {similarMode !== 'similar' && (
                  <button
                    type="button"
                    onClick={() => setSimilarMode('similar')}
                    className="font-bold text-indigo-600 hover:underline"
                  >
                    Xem tất cả cùng danh mục →
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {similarSuggestions.map(({ product, diff, diffLabel }) => (
                  <div
                    key={product.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <Link
                        href={`/san-pham/${product.id}`}
                        className="text-sm font-bold text-slate-900 hover:text-indigo-600 line-clamp-1"
                      >
                        {product.name}
                      </Link>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm font-bold text-indigo-700">
                          {formatVND(product.price_amount)}
                        </span>
                        <span
                          className={`text-[11px] font-bold ${
                            diff < 0 ? 'text-emerald-700' : 'text-slate-600'
                          }`}
                        >
                          {diffLabel}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const res = addToCart(product, 1);
                          if (res.ok) showToast(`Đã thêm "${product.name}" vào giỏ hàng`, 'success');
                        }}
                        className="flex-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition"
                      >
                        + Giỏ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const pair = Array.from(
                            new Set([originProduct.id, product.id, ...compareIds])
                          ).slice(0, 4);
                          setCompareIds(pair);
                          router.push('/so-sanh');
                        }}
                        className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition"
                      >
                        So sánh với món này
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Personalized Video-to-Shop Recommendations */}
        <RecommendedProducts
          limit={4}
          variant="ai-page"
          title="Sản phẩm dành cho bạn (từ Video đã xem)"
        />

        {/* Quick Decision Links */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/so-sanh"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
          >
            So sánh thông minh
          </Link>
          <Link
            href="/ngan-sach"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
          >
            Budget Guardian
          </Link>
          <Link
            href="/ai-lab"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
          >
            AI Evaluation Lab
          </Link>
        </div>

        {/* Chat area */}
        <div className="flex-1 flex flex-col gap-4 min-h-[340px]">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-5 py-6">
              <p className="text-[var(--color-muted)] text-center text-sm">
                Chọn nhanh một câu gợi ý hoặc tự nhập câu hỏi bên dưới (không tự gửi khi mở trang):
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {SUGGESTED_QUERIES.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSubmit(q)}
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
                      <div className="w-8 h-8 rounded-full bg-indigo-100 flex-shrink-0 flex items-center justify-center mt-1 text-indigo-600 font-bold text-xs">
                        AI
                      </div>
                      <div className="flex-1">
                        {msg.error ? (
                          <div className="bg-red-50 border border-red-200 rounded-2xl rounded-tl-sm px-4 py-3">
                            <p className="text-red-700 text-sm mb-2">{msg.content}</p>
                            {idx > 0 && messages[idx - 1]?.role === 'user' && (
                              <button
                                type="button"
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
                  <div className="w-8 h-8 rounded-full bg-indigo-100 flex-shrink-0 flex items-center justify-center text-indigo-600 font-bold text-xs">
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

        {/* Input area */}
        <div className="sticky bottom-4">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-lg p-3">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, 1000))}
              onKeyDown={handleKeyDown}
              placeholder="Hỏi AI: 'Tôi cần tai nghe dưới 1 triệu'..."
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
            Chế độ Demo — Phản hồi từ dữ liệu mẫu theo contract POST /ai/chat
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function AiPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <AiPageContent />
    </Suspense>
  );
}

function AiProductCard({ product }: { product: AiProduct }) {
  const { addToast } = useToast();
  const { addToCart, toggleCompareId, compareIds } = useWebCommerce();
  const href = product.product_path.startsWith('/') ? product.product_path : `/san-pham/${product.id}`;
  const evidence = getEvidenceForProduct(product.id);
  const firstEv = evidence[0];
  const fullProd = MOCK_PRODUCTS.find((p) => p.id === product.id);
  const inCompare = compareIds.includes(product.id);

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
        {fullProd && fullProd.in_stock && (
          <button
            type="button"
            onClick={() => {
              const res = addToCart(fullProd, 1);
              if (res.ok) addToast(`Đã thêm "${product.name}" vào giỏ hàng`, 'success');
              else if (res.reason === 'LIMIT_REACHED') addToast('Đã đạt tối đa 10 sản phẩm trong giỏ.', 'warning');
            }}
            className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700 transition"
          >
            + Giỏ
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            const res = toggleCompareId(product.id);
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
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
            inCompare
              ? 'bg-indigo-50 border-indigo-400 text-indigo-700'
              : 'bg-white border-gray-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-600'
          }`}
        >
          {inCompare ? '✓ So sánh' : '+ So sánh'}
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
