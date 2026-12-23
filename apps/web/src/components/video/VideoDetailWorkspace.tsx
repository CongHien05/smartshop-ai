'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { commerceApi } from '@/lib/api/commerce';
import type { ProductCard, VideoCard } from '@/lib/types';
import { getEvidenceForVideo, type VideoEvidenceMarker } from '@/lib/v3-fixtures';
import { formatDate, formatDuration, formatVND } from '@/lib/utils';
import VideoPlayer from './VideoPlayer';
import VideoEvidencePanel from './VideoEvidencePanel';
import TrustLensPanel from './TrustLensPanel';
import ProductThumbnail from '@/components/ui/ProductThumbnail';
import { getTrustLensClaimsForVideo, type TrustLensClaim } from '@/lib/trustlens-claims';

interface VideoDetailWorkspaceProps {
  video: VideoCard;
  products: ProductCard[];
  shopName?: string;
}

function VideoDetailWorkspaceInner({ video, products, shopName }: VideoDetailWorkspaceProps) {
  const searchParams = useSearchParams();
  const initialT = Number(searchParams.get('t') ?? '0');

  const markers = getEvidenceForVideo(video.id);
  const claims = getTrustLensClaimsForVideo(video.id);
  const initialMatched = initialT > 0 ? markers.find((m) => m.timestampSeconds === initialT) : undefined;

  const [url, setUrl] = useState<string>('');
  const [error, setError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [seekRequest, setSeekRequest] = useState<{ seconds: number; nonce: number } | null>(
    initialT > 0 ? { seconds: initialT, nonce: 1 } : null
  );
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(initialMatched?.id ?? null);
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [highlightedProductIds, setHighlightedProductIds] = useState<string[]>(
    initialMatched?.productIds ?? []
  );

  useEffect(() => {
    let cancelled = false;
    commerceApi
      .getVideoPlayback(video.id, { forceRefresh: retryNonce > 0 })
      .then((res) => {
        if (cancelled) return;
        if ('data' in res && res.data.url) {
          setUrl(res.data.url);
          setError(false);
        } else {
          setError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [video.id, retryNonce]);

  const handleSelectMarker = (marker: VideoEvidenceMarker) => {
    setActiveMarkerId(marker.id);
    setHighlightedProductIds(marker.productIds);
    setSeekRequest((prev) => ({
      seconds: marker.timestampSeconds,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  const handleSelectClaim = (claim: TrustLensClaim) => {
    setActiveClaimId(claim.id);
    setHighlightedProductIds([claim.productId]);
    setSeekRequest((prev) => ({
      seconds: claim.timestampSeconds,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Video player & info */}
      <div className="lg:col-span-2 space-y-5">
        {error ? (
          <div className="bg-slate-900 rounded-2xl aspect-[9/16] max-h-[70vh] flex flex-col items-center justify-center text-white text-sm gap-3 p-6 text-center">
            <p>Không thể tải luồng phát video.</p>
            <button
              type="button"
              onClick={() => {
                setError(false);
                setUrl('');
                setRetryNonce((n) => n + 1);
              }}
              className="px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-medium transition"
            >
              Thử lại
            </button>
          </div>
        ) : !url ? (
          <div className="bg-slate-900 rounded-2xl aspect-[9/16] max-h-[70vh] flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        ) : (
          <div className="bg-black rounded-2xl overflow-hidden aspect-[9/16] max-h-[70vh] w-full max-w-[420px] mx-auto shadow-xl">
            <VideoPlayer
              src={url}
              isActive={true}
              seekRequest={seekRequest}
              markers={markers}
              onSelectMarker={handleSelectMarker}
              onRetry={() => {
                setError(false);
                setUrl('');
                setRetryNonce((n) => n + 1);
              }}
              className="w-full h-full"
            />
          </div>
        )}

        {/* Video info */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h1 className="text-xl font-bold text-[var(--color-text)]">{video.caption}</h1>
            <Link
              href={`/video?v=${video.id}`}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 transition"
            >
              Mở trong Feed cuộn dọc →
            </Link>
          </div>
          <div className="flex flex-wrap gap-4 text-sm text-[var(--color-muted)]">
            <Link href={`/cua-hang/${video.shop_id}`} className="hover:text-indigo-600 transition">
              Cửa hàng: {shopName || 'Cửa hàng'}
            </Link>
            {video.published_at && <span>Ngày đăng: {formatDate(video.published_at)}</span>}
            {video.duration_ms && <span>Thời lượng: {formatDuration(video.duration_ms)}</span>}
          </div>
        </div>

        {/* TrustLens Claim Verification Panel */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-indigo-100">
          <TrustLensPanel
            claims={claims}
            activeClaimId={activeClaimId}
            onSelectClaim={handleSelectClaim}
          />
        </div>

        {/* Video Evidence Panel */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <VideoEvidencePanel
            markers={markers}
            activeMarkerId={activeMarkerId}
            onSelectMarker={handleSelectMarker}
          />
        </div>
      </div>

      {/* Products sidebar */}
      <div className="lg:col-span-1">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 sticky top-24">
          <h2 className="font-semibold text-[var(--color-text)] mb-4">
            Sản phẩm trong video ({products.length})
          </h2>

          {products.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)] text-center py-6">
              Chưa có sản phẩm liên kết
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {products.map((p) => {
                const highlighted = highlightedProductIds.includes(p.id);
                return (
                  <Link
                    key={p.id}
                    href={`/san-pham/${p.id}`}
                    className={`flex gap-3 p-3 rounded-xl transition-all border ${
                      highlighted
                        ? 'bg-indigo-50 border-indigo-400 ring-2 ring-indigo-200'
                        : 'hover:bg-indigo-50 border-gray-100 hover:border-indigo-200'
                    }`}
                  >
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-indigo-50 flex-shrink-0">
                      <ProductThumbnail
                        name={p.name}
                        thumbnailUrl={p.thumbnail_url}
                        initialClassName="text-xl font-bold text-indigo-400"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[var(--color-text)] line-clamp-2 leading-tight">
                        {p.name}
                      </p>
                      <p className="text-sm font-bold text-indigo-600 mt-1">
                        {formatVND(p.price_amount)}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className={`inline-block text-xs px-2 py-0.5 rounded-full ${
                            p.in_stock ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {p.in_stock ? 'Còn hàng' : 'Hết hàng'}
                        </span>
                        {highlighted && (
                          <span className="text-[10px] font-bold text-indigo-700">
                            Đang minh họa
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-gray-100 space-y-2">
            <Link
              href={`/cua-hang/${video.shop_id}`}
              className="flex items-center justify-center gap-2 w-full py-2.5 bg-indigo-50 text-indigo-700 rounded-xl text-sm font-medium hover:bg-indigo-100 transition-colors"
            >
              Xem cửa hàng
            </Link>
            <Link
              href="/so-sanh"
              className="flex items-center justify-center gap-2 w-full py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-medium hover:bg-slate-50 transition-colors"
            >
              So sánh sản phẩm →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VideoDetailWorkspace(props: VideoDetailWorkspaceProps) {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-500">
          Đang tải trình phát video và bằng chứng...
        </div>
      }
    >
      <VideoDetailWorkspaceInner {...props} />
    </Suspense>
  );
}
