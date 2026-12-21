'use client';

import React, { useEffect, useState, Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { commerceApi, invalidateVideoPlaybackCache } from '@/lib/api/commerce';
import { formatShopFallbackName, useShopDirectory } from '@/lib/api/shop-directory';
import { DEMO_MODE } from '@/lib/mocks';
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
}

function VideoDetailWorkspaceInner({ video, products }: VideoDetailWorkspaceProps) {
  const searchParams = useSearchParams();
  const initialT = Number(searchParams.get('t') ?? '0');

  const markers = DEMO_MODE ? getEvidenceForVideo(video.id) : [];
  const claims = DEMO_MODE ? getTrustLensClaimsForVideo(video.id) : [];
  const initialMatched = initialT > 0 ? markers.find((m) => m.timestampSeconds === initialT) : undefined;

  const shopDirectory = useShopDirectory(useMemo(() => [video.shop_id], [video.shop_id]));
  const shopName = formatShopFallbackName(video.shop_id, shopDirectory[video.shop_id]?.name);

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

  const handleRetry = () => {
    invalidateVideoPlaybackCache(video.id);
    setError(false);
    setUrl('');
    setRetryNonce((n) => n + 1);
  };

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
      <div className="lg:col-span-2 space-y-5">
        {error ? (
          <div className="bg-slate-950 rounded-2xl aspect-[9/16] max-h-[70vh] w-full max-w-[420px] mx-auto flex flex-col items-center justify-center text-white text-sm p-6 text-center">
            <p className="font-semibold">Không thể tải luồng phát video.</p>
            <p className="text-xs text-white/60 mt-1">Vui lòng kiểm tra kết nối và thử lại.</p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-4 min-h-10 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold transition"
            >
              Thử tải lại
            </button>
          </div>
        ) : !url ? (
          <div className="bg-slate-950 rounded-2xl aspect-[9/16] max-h-[70vh] w-full max-w-[420px] mx-auto flex items-center justify-center">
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
              className="w-full h-full"
            />
          </div>
        )}

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h1 className="text-xl font-bold text-[var(--color-text)]">{video.caption ?? 'Video sản phẩm'}</h1>
            <Link
              href={`/video?v=${encodeURIComponent(video.id)}`}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 transition"
            >
              Mở trong Feed cuộn dọc →
            </Link>
          </div>
          <div className="flex flex-wrap gap-4 text-sm text-[var(--color-muted)]">
            <span>
              Cửa hàng:{' '}
              <Link href={`/cua-hang/${video.shop_id}`} className="font-semibold text-indigo-600 hover:underline">
                {shopName}
              </Link>
            </span>
            {video.published_at && <span>Ngày đăng: {formatDate(video.published_at)}</span>}
            {video.duration_ms ? <span>Thời lượng: {formatDuration(video.duration_ms)}</span> : null}
          </div>
        </div>

        {DEMO_MODE && claims.length > 0 && (
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-indigo-100">
            <TrustLensPanel
              claims={claims}
              activeClaimId={activeClaimId}
              onSelectClaim={handleSelectClaim}
            />
          </div>
        )}

        {DEMO_MODE && markers.length > 0 && (
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <VideoEvidencePanel
              markers={markers}
              activeMarkerId={activeMarkerId}
              onSelectMarker={handleSelectMarker}
            />
          </div>
        )}
      </div>

      <div className="lg:col-span-1">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 sticky top-24">
          <h2 className="font-bold text-slate-900 mb-4">
            Sản phẩm trong video ({products.length})
          </h2>
          {products.length === 0 ? (
            <p className="text-sm text-slate-500">Video này chưa liên kết sản phẩm nào.</p>
          ) : (
            <div className="space-y-3">
              {products.map((product) => {
                const isHighlighted = highlightedProductIds.includes(product.id);
                return (
                  <Link
                    key={product.id}
                    href={`/san-pham/${product.id}`}
                    className={`flex items-center gap-3 p-3 rounded-xl border transition ${
                      isHighlighted
                        ? 'border-indigo-400 bg-indigo-50/70'
                        : 'border-slate-100 hover:border-indigo-200 hover:bg-slate-50'
                    }`}
                  >
                    <ProductThumbnail
                      src={product.thumbnail_url}
                      alt={product.name}
                      className="w-14 h-14 rounded-lg shrink-0 border border-slate-100"
                      fallbackTextClassName="text-lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 line-clamp-2">{product.name}</p>
                      <p className="text-sm font-bold text-indigo-700 mt-0.5">{formatVND(product.price_amount)}</p>
                      <span className={`text-[11px] font-medium ${product.in_stock ? 'text-green-600' : 'text-slate-400'}`}>
                        {product.in_stock ? 'Còn hàng' : 'Hết hàng'}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VideoDetailWorkspace(props: VideoDetailWorkspaceProps) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-slate-500">Đang tải video…</p>}>
      <VideoDetailWorkspaceInner {...props} />
    </Suspense>
  );
}
