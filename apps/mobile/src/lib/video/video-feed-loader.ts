// ============================================================
// DECOUPLED REAL VIDEO FEED, PLAYBACK & PRODUCTS LOADER (M04)
// Strictly adheres to API-DESIGN-v1.0.md Section 4.5 & 8:
// - GET /videos/feed returns only { id, caption, duration_ms, published_at, shop_id }
// - GET /videos/{id}/playback & GET /videos/{id}/products load independently on demand
// - Deduplicates concurrent playback refreshes
// - Max 1 automatic refresh per play session when signed URL expires
// - Ignores stale responses via generation counter (swipe/account switch safe)
// - Never falls back to Demo fixtures on Real Mode error
// ============================================================

import type { ProductCard, VideoFeedDto } from '../types';
import type { ApiResult } from '../api/http-core';
import { isPlaybackUrlExpired } from '../api/routing';

export interface PlaybackLease {
  videoId: string;
  url: string;
  expiresAt: string;
  refreshAttempts: number;
}

export interface VideoFeedLoaderDeps {
  getVideoFeed: (cursor?: string) => Promise<ApiResult<{ items: VideoFeedDto[]; next_cursor: string | null }>>;
  getVideoPlayback: (videoId: string) => Promise<ApiResult<{ url: string; expires_at: string }>>;
  getVideoProducts: (videoId: string) => Promise<ApiResult<{ items: ProductCard[]; next_cursor: string | null }>>;
  nowMs?: () => number;
}

export interface VideoResolutionResult {
  stale: boolean;
  ok: boolean;
  url?: string;
  expiresAt?: string;
  errorCode?: string;
  errorMessage?: string;
  isRemoved?: boolean;
}

export interface VideoProductsResolutionResult {
  stale: boolean;
  ok: boolean;
  products: ProductCard[];
  errorCode?: string;
  errorMessage?: string;
}

export function createRealVideoLoader(deps: VideoFeedLoaderDeps) {
  let activeGeneration = 0;
  const inflightPlayback = new Map<string, Promise<ApiResult<{ url: string; expires_at: string }>>>();
  const leaseCache = new Map<string, PlaybackLease>();
  const nowFn = deps.nowMs ?? (() => Date.now());

  function invalidateSession(): number {
    activeGeneration += 1;
    inflightPlayback.clear();
    leaseCache.clear();
    return activeGeneration;
  }

  async function loadFeedPage(cursor?: string) {
    const gen = activeGeneration;
    const res = await deps.getVideoFeed(cursor);
    if (gen !== activeGeneration) {
      return { stale: true as const, ok: false as const, items: [] as VideoFeedDto[], nextCursor: null };
    }
    if (!res.ok) {
      return {
        stale: false as const,
        ok: false as const,
        items: [] as VideoFeedDto[],
        nextCursor: null,
        errorCode: res.error.code,
        errorMessage: res.error.message,
      };
    }
    return {
      stale: false as const,
      ok: true as const,
      items: res.data.items,
      nextCursor: res.data.next_cursor,
    };
  }

  /**
   * Resolves a valid signed URL for `videoId`. Never returns `undefined` URL on success.
   * Deduplicates concurrent requests; allows at most 1 auto-refresh when expired.
   */
  async function resolvePlaybackUrl(params: {
    videoId: string;
    forceRefresh?: boolean;
    expectedGeneration?: number;
  }): Promise<VideoResolutionResult> {
    const gen = params.expectedGeneration ?? activeGeneration;
    const existing = leaseCache.get(params.videoId);

    if (
      existing &&
      !params.forceRefresh &&
      !isPlaybackUrlExpired(existing.expiresAt, 15000, nowFn())
    ) {
      return {
        stale: gen !== activeGeneration,
        ok: true,
        url: existing.url,
        expiresAt: existing.expiresAt,
      };
    }

    // Enforce max 1 automatic refresh per playback session on expiry
    if (params.forceRefresh && existing && existing.refreshAttempts >= 1) {
      return {
        stale: gen !== activeGeneration,
        ok: false,
        errorCode: 'PLAYBACK_REFRESH_LIMIT',
        errorMessage: 'Liên kết video đã hết hạn sau khi tự làm mới. Vui lòng bấm Thử lại.',
      };
    }

    let reqPromise = inflightPlayback.get(params.videoId);
    if (!reqPromise) {
      reqPromise = deps.getVideoPlayback(params.videoId).finally(() => {
        inflightPlayback.delete(params.videoId);
      });
      inflightPlayback.set(params.videoId, reqPromise);
    }

    const res = await reqPromise;
    if (gen !== activeGeneration) {
      return { stale: true, ok: false };
    }

    if (!res.ok) {
      const removed = res.status === 404 || res.error.code === 'NOT_FOUND' || res.error.code === 'VIDEO_NOT_READY';
      return {
        stale: false,
        ok: false,
        errorCode: res.error.code,
        errorMessage: removed
          ? 'Video hiện không còn công khai hoặc đã bị gỡ.'
          : res.error.message,
        isRemoved: removed,
      };
    }

    if (!res.data?.url || typeof res.data.url !== 'string') {
      return {
        stale: false,
        ok: false,
        errorCode: 'MEDIA_UNAVAILABLE',
        errorMessage: 'Máy chủ không trả về địa chỉ phát video hợp lệ.',
      };
    }

    const nextAttempts = params.forceRefresh ? (existing?.refreshAttempts ?? 0) + 1 : 0;
    leaseCache.set(params.videoId, {
      videoId: params.videoId,
      url: res.data.url,
      expiresAt: res.data.expires_at,
      refreshAttempts: nextAttempts,
    });

    return {
      stale: false,
      ok: true,
      url: res.data.url,
      expiresAt: res.data.expires_at,
    };
  }

  /**
   * Loads products independently so product API failure never blocks video playback.
   */
  async function resolveProducts(params: {
    videoId: string;
    expectedGeneration?: number;
  }): Promise<VideoProductsResolutionResult> {
    const gen = params.expectedGeneration ?? activeGeneration;
    const res = await deps.getVideoProducts(params.videoId);
    if (gen !== activeGeneration) {
      return { stale: true, ok: false, products: [] };
    }
    if (!res.ok) {
      return {
        stale: false,
        ok: false,
        products: [],
        errorCode: res.error.code,
        errorMessage: res.error.message,
      };
    }
    return {
      stale: false,
      ok: true,
      products: Array.isArray(res.data?.items) ? res.data.items : [],
    };
  }

  function resetRefreshBudget(videoId: string) {
    const existing = leaseCache.get(videoId);
    if (existing) {
      leaseCache.set(videoId, { ...existing, refreshAttempts: 0 });
    }
  }

  function getCurrentGeneration(): number {
    return activeGeneration;
  }

  return {
    invalidateSession,
    getCurrentGeneration,
    loadFeedPage,
    resolvePlaybackUrl,
    resolveProducts,
    resetRefreshBudget,
  };
}
