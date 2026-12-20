// ============================================================
// MOBILE VIDEO SESSION STORE (Pure helpers for M01-M04)
// - Per-(videoId, productId) quantity drafts (prevents shared selectedQty bug)
// - Session resume context keyed by videoId (no signed URLs stored)
// - Separates saved resume position from explicit deep-link seeks
// ============================================================

export interface VideoResumeContext {
  videoId: string;
  mediaVersion: string;
  positionSec: number;
  userPaused: boolean;
  muted: boolean;
  selectedProductId: string | null;
  updatedAtMs: number;
}

export type VideoProductDraftMap = Record<string, number>;

export function makeVideoProductKey(videoId: string, productId: string): string {
  return `${videoId}::${productId}`;
}

export function getVideoProductDraftQty(
  drafts: VideoProductDraftMap,
  videoId: string,
  productId: string
): number {
  const raw = drafts[makeVideoProductKey(videoId, productId)];
  if (!Number.isFinite(raw) || raw < 1) return 1;
  return Math.floor(raw);
}

export function setVideoProductDraftQty(
  drafts: VideoProductDraftMap,
  videoId: string,
  productId: string,
  qty: number,
  maxQty = 10
): VideoProductDraftMap {
  const safe = Math.max(1, Math.min(maxQty, Math.floor(Number.isFinite(qty) ? qty : 1)));
  return {
    ...drafts,
    [makeVideoProductKey(videoId, productId)]: safe,
  };
}

export function resetVideoProductDraftQty(
  drafts: VideoProductDraftMap,
  videoId: string,
  productId: string
): VideoProductDraftMap {
  const key = makeVideoProductKey(videoId, productId);
  if (!(key in drafts)) return drafts;
  const next = { ...drafts };
  delete next[key];
  return next;
}

/**
 * Drops stale drafts for products removed from a video or hidden from catalog.
 */
export function pruneVideoProductDrafts(
  drafts: VideoProductDraftMap,
  videoId: string,
  validProductIds: string[]
): VideoProductDraftMap {
  const validSet = new Set(validProductIds);
  const prefix = `${videoId}::`;
  let changed = false;
  const next: VideoProductDraftMap = {};

  for (const [key, val] of Object.entries(drafts)) {
    if (key.startsWith(prefix)) {
      const pid = key.slice(prefix.length);
      if (!validSet.has(pid)) {
        changed = true;
        continue;
      }
    }
    next[key] = val;
  }
  return changed ? next : drafts;
}

/**
 * Resolves which video to restore when opening or returning to the Video tab.
 * Never mixes an old resume position with a newly requested deep-link seek.
 */
export function resolveVideoResumeState(params: {
  validVideoIds: string[];
  routeVideoId?: string;
  lastActiveVideoId: string | null;
  resumeMap: Record<string, VideoResumeContext>;
}): {
  targetVideoId: string | null;
  resumeContext: VideoResumeContext | null;
  hiddenVideoNotice: string | null;
} {
  if (params.validVideoIds.length === 0) {
    return { targetVideoId: null, resumeContext: null, hiddenVideoNotice: null };
  }

  if (params.routeVideoId) {
    if (params.validVideoIds.includes(params.routeVideoId)) {
      return {
        targetVideoId: params.routeVideoId,
        resumeContext: params.resumeMap[params.routeVideoId] ?? null,
        hiddenVideoNotice: null,
      };
    }
    const fallbackId = params.validVideoIds[0];
    return {
      targetVideoId: fallbackId,
      resumeContext: params.resumeMap[fallbackId] ?? null,
      hiddenVideoNotice:
        'Video được liên kết hiện đã bị ẩn hoặc không còn khả dụng. Đã chuyển sang clip hợp lệ khác.',
    };
  }

  if (params.lastActiveVideoId) {
    if (params.validVideoIds.includes(params.lastActiveVideoId)) {
      return {
        targetVideoId: params.lastActiveVideoId,
        resumeContext: params.resumeMap[params.lastActiveVideoId] ?? null,
        hiddenVideoNotice: null,
      };
    }
    const fallbackId = params.validVideoIds[0];
    return {
      targetVideoId: fallbackId,
      resumeContext: params.resumeMap[fallbackId] ?? null,
      hiddenVideoNotice:
        'Video bạn xem trước đó đã bị ẩn hoặc gỡ bỏ. Đã chuyển sang clip khả dụng khác.',
    };
  }

  const firstId = params.validVideoIds[0];
  return {
    targetVideoId: firstId,
    resumeContext: params.resumeMap[firstId] ?? null,
    hiddenVideoNotice: null,
  };
}

/**
 * Guards against counting seek/scrub jumps as genuine watch duration.
 * Only positive organic playback increments (<= 2.5s per tick) accrue watched seconds.
 */
export function computeOrganicWatchDeltaSec(
  prevSec: number,
  nextSec: number,
  isScrubbingOrSeeking: boolean
): number {
  if (isScrubbingOrSeeking) return 0;
  if (!Number.isFinite(prevSec) || !Number.isFinite(nextSec)) return 0;
  const delta = nextSec - prevSec;
  if (delta <= 0 || delta > 2.5) return 0;
  return delta;
}
