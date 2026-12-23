'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Button, Spinner } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { webApi } from '@/lib/api/client';
import { formatVND } from '@/lib/utils';
import type { AiAnswer, AiProduct, Page, ProductCard } from '@/lib/types';
import RecommendedProducts from '@/components/video/RecommendedProducts';
import { toggleComparisonProduct } from '@/lib/recommendation-demo-engine';
import { getEvidenceForProduct, formatTimestampMmSs } from '@/lib/v3-fixtures';
import { useAuth } from '@/components/auth/AuthProvider';

const SUGGESTED_QUERIES = [
  'Có món công nghệ nào dưới 200k không?',
  'Tư vấn tai nghe dưới 500 nghìn',
  'Tìm sản phẩm phù hợp để học online',
  'Tôi cần quà tặng dưới 300.000 đồng',
  'Bàn phím cơ hoặc chuột không dây',
  'Mỹ phẩm dưỡng da nhẹ dịu',
];

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  answer?: AiAnswer;
  errorKind?: 'unauthenticated' | 'rate_limit' | 'unavailable' | 'generic';
};

export default function AiPage() {
  const { status } = useAuth();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [catalogThumbMap, setCatalogThumbMap] = useState<Record<string, string | null>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { addToast: showToast } = useToast();

  // Fetch public catalog thumbnails once to enrich AiProduct cards (POST /ai/chat omits thumbnail_url)
  useEffect(() => {
    let active = true;
    void webApi.request<Page<ProductCard>>('/products?limit=100').then((res) => {
      if (!active || !res.ok) return;
      const map: Record<string, string | null> = {};
      for (const item of res.data.items) {
        map[item.id] = item.thumbnail_url ?? null;
      }
      setCatalogThumbMap(map);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const classifyError = (err: { code?: string; message?: string }): { content: string; kind: NonNullable<Message['errorKind']> } => {
    const code = err.code ?? '';
    if (code === 'UNAUTHENTICATED' || code === 'FORBIDDEN') {
      return {
        kind: 'unauthenticated',
        content: 'Bạn cần đăng nhập bằng tài khoản người mua để trò chuyện với Trợ lý AI Gemini.',
      };
    }
    if (code === 'RATE_LIMITED' || code === 'TOO_MANY_REQUESTS') {
      return {
        kind: 'rate_limit',
        content: 'Bạn đã gửi quá nhanh (giới hạn 6 câu hỏi/phút). Vui lòng đợi vài chục giây rồi thử lại.',
      };
    }
    if (code === 'AI_UNAVAILABLE' || code === 'SERVICE_UNAVAILABLE' || code === 'TIMEOUT') {
      return {
        kind: 'unavailable',
        content: 'Dịch vụ AI Gemini tạm thời chưa phản hồi. Đây là lỗi kết nối dịch vụ, không phải do hết sản phẩm phù hợp.',
      };
    }
    return {
      kind: 'generic',
      content: err.message || 'Không thể kết nối Trợ lý AI lúc này. Vui lòng thử lại.',
    };
  };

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
      const res = await webApi.request<AiAnswer>('/ai/chat', {
        method: 'POST',
        body: { question: q },
      });

      if (res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: res.data.message || 'Đã nhận phản hồi từ SmartShop AI.',
            answer: res.data,
          },
        ]);
      } else {
        const classified = classifyError(res.error);
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: classified.content,
            errorKind: classified.kind,
          },
        ]);
        if (classified.kind !== 'unauthenticated') {
          showToast(classified.content, 'error');
        }
      }
    } catch {
      const msg = 'Không thể kết nối máy chủ AI. Vui lòng kiểm tra mạng và thử lại.';
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: msg,
          errorKind: 'unavailable',
        },
      ]);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 80);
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
    <div className="flex flex-col min-h-screen bg-slate-50/70">
      <Header />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-6 flex flex-col gap-5">
        {/* Compact Assistant Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl px-5 py-4 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.344.346a3.001 3.001 0 00-.868 2.122V18a2 2 0 11-4 0v-.232a3.001 3.001 0 00-.868-2.122l-.344-.346z" />
              </svg>
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 leading-tight">
                Trợ Lý Mua Sắm AI
              </h1>
              <p className="text-xs text-slate-500">
                Hỏi đáp tự nhiên bằng tiếng Việt · Tư vấn trực tiếp từ danh mục SmartShop AI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
              >
                Cuộc trò chuyện mới
              </button>
            )}
            <Link
              href="/so-sanh"
              className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition"
            >
              So sánh
            </Link>
          </div>
        </header>

        {/* Auth banner if Guest */}
        {status === 'guest' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>Đăng nhập tài khoản người mua để gửi câu hỏi tới Gemini AI (giới hạn 6 câu/phút).</span>
            <Link
              href="/dang-nhap"
              className="px-3.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 transition shrink-0"
            >
              Đăng nhập ngay
            </Link>
          </div>
        )}

        {/* Chat Workspace */}
        <section className="flex-1 flex flex-col gap-4 bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-sm min-h-[420px]">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-5">
              <div className="w-14 h-14 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600">
                <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Bạn đang muốn tìm sản phẩm gì?</h2>
                <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                  Thử mô tả nhu cầu, khoảng giá hoặc món quà bạn cần — trợ lý sẽ đối chiếu với danh mục thực tế.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 justify-center max-w-2xl">
                {SUGGESTED_QUERIES.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSubmit(q)}
                    className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-full text-xs sm:text-sm text-slate-700 hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 transition"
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
                      <div className="max-w-[82%] bg-indigo-600 text-white rounded-2xl rounded-br-sm px-4 py-2.5 text-sm leading-relaxed shadow-sm">
                        {msg.content}
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 shrink-0 flex items-center justify-center text-xs font-black mt-0.5">
                        AI
                      </div>
                      <div className="flex-1 min-w-0">
                        {msg.errorKind ? (
                          <div className="bg-rose-50 border border-rose-200 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-rose-800 space-y-2">
                            <p>{msg.content}</p>
                            <div className="flex flex-wrap items-center gap-2">
                              {msg.errorKind === 'unauthenticated' ? (
                                <Link
                                  href="/dang-nhap"
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition"
                                >
                                  Đăng nhập
                                </Link>
                              ) : idx > 0 && messages[idx - 1]?.role === 'user' ? (
                                <button
                                  type="button"
                                  onClick={() => handleRetry(messages[idx - 1].content)}
                                  className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition"
                                >
                                  Thử lại câu hỏi
                                </button>
                              ) : null}
                            </div>
                          </div>
                        ) : (
                          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl rounded-tl-sm px-4 py-3.5 space-y-3">
                            <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                              {msg.content}
                            </p>
                            {msg.answer?.status === 'no_match' && (
                              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                                Chưa tìm thấy sản phẩm khớp chính xác tiêu chí này trong danh mục hiện tại. Bạn có thể nới rộng mức giá hoặc thử từ khóa khác.
                              </div>
                            )}
                            {msg.answer?.products && msg.answer.products.length > 0 && (
                              <div className="space-y-2 pt-1">
                                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                                  Sản phẩm phù hợp ({msg.answer.products.length})
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  {msg.answer.products.map((p) => (
                                    <AiProductCard
                                      key={p.id}
                                      product={p}
                                      thumbnailUrl={catalogThumbMap[p.id] ?? null}
                                    />
                                  ))}
                                </div>
                              </div>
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
                  <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 shrink-0 flex items-center justify-center text-xs font-black">
                    AI
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2">
                    <Spinner size="sm" />
                    <span className="text-sm text-slate-500">Gemini đang đối chiếu danh mục...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </section>

        {/* Sticky Chat Composer */}
        <div className="sticky bottom-3 z-20">
          <div className="bg-white border border-slate-300 rounded-2xl shadow-lg p-3">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, 1000))}
              onKeyDown={handleKeyDown}
              placeholder="Ví dụ: Có món công nghệ nào dưới 200k không?"
              rows={2}
              disabled={loading}
              className="w-full resize-none text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
            />
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
              <span className="text-[11px] text-slate-400">
                {input.length}/1000 · Enter gửi · Shift+Enter xuống dòng
              </span>
              <Button
                onClick={() => void handleSubmit(input)}
                disabled={!input.trim() || loading}
                loading={loading}
                size="sm"
              >
                Gửi câu hỏi
              </Button>
            </div>
          </div>
        </div>

        {/* Personalized Recommendations (secondary below chat) */}
        <RecommendedProducts
          limit={4}
          variant="ai-page"
          title="Gợi ý cá nhân hóa dành cho bạn"
        />
      </main>

      <Footer />
    </div>
  );
}

function AiProductCard({
  product,
  thumbnailUrl,
}: {
  product: AiProduct;
  thumbnailUrl: string | null;
}) {
  const { addToast } = useToast();
  const href = '/san-pham/' + encodeURIComponent(product.id);
  const evidence = getEvidenceForProduct(product.id);
  const firstEv = evidence[0];

  return (
    <div className="flex flex-col gap-2.5 p-3 bg-white rounded-xl border border-slate-200 hover:border-indigo-300 transition shadow-xs">
      <Link href={href} className="flex gap-3 items-center hover:opacity-90">
        <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 border border-slate-100 shrink-0">
          <ProductThumbnail
            name={product.name}
            thumbnailUrl={thumbnailUrl}
            initialClassName="text-xl font-bold text-indigo-400"
          />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900 line-clamp-2 leading-tight">
            {product.name}
          </p>
          <p className="text-sm font-black text-indigo-600 mt-1">
            {formatVND(product.price_amount)}
          </p>
          <span className={`inline-block text-[11px] font-medium mt-0.5 ${product.in_stock ? 'text-emerald-600' : 'text-slate-400'}`}>
            {product.in_stock ? 'Còn hàng' : 'Hết hàng'}
          </span>
        </div>
      </Link>

      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
        <Link
          href={href}
          className="px-2.5 py-1 rounded-lg bg-indigo-600 text-[11px] font-semibold text-white hover:bg-indigo-700 transition"
        >
          Xem chi tiết
        </Link>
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
          className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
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
