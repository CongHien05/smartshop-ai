// ============================================================
// SMARTSHOP PULSE — PURE STORAGE & PIN / LIKE ENGINE (V7.3)
// Strictly separates:
// 1) Personal liked videos (scoped by mode + userScope)
// 2) Personal pinned video moments (scoped by mode + userScope + videoId + sourceId + mediaVersion)
// 3) Product wishlist (noel-store)
// 4) Last-watched resume (video-session-store)
// 5) TrustLens evidence (evidence-repository)
// ============================================================

import { sanitizeStorageKey } from '../noel/noel-storage';

export interface PinnedVideoMoment {
  id: string;
  videoId: string;
  sourceId: string;
  mediaVersion: string;
  productId: string | null;
  hook: string;
  timestampSec: number;
  durationSec: number;
  createdAt: string;
}

export const MAX_PINS_PER_VIDEO = 5;
export const MAX_TOTAL_PINS = 30;
export const MAX_LIKED_VIDEOS = 60;

export function buildPulseLikedKey(mode: 'demo' | 'real', userScope: string): string {
  return sanitizeStorageKey(`smartshop.pulse.likes.v1.${mode}.${userScope || 'guest'}`);
}

export function buildPulsePinsKey(mode: 'demo' | 'real', userScope: string): string {
  return sanitizeStorageKey(`smartshop.pulse.pins.v1.${mode}.${userScope || 'guest'}`);
}

export function formatPulseClock(sec: number): string {
  const clamped = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function clampPinTimestamp(sec: number, durationSec: number): number {
  if (!Number.isFinite(sec) || sec < 0) return 0;
  const safeDur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 8;
  const clamped = Math.min(sec, Math.max(0, safeDur - 0.05));
  return Math.round(clamped * 10) / 10;
}

export function parseStoredLikedVideos(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim() && !seen.has(item)) {
        seen.add(item);
        out.push(item);
        if (out.length >= MAX_LIKED_VIDEOS) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function parseStoredPinnedMoments(raw: string | null): PinnedVideoMoment[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: PinnedVideoMoment[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Partial<PinnedVideoMoment>;
      if (
        typeof e.id === 'string' &&
        typeof e.videoId === 'string' &&
        typeof e.sourceId === 'string' &&
        typeof e.mediaVersion === 'string' &&
        typeof e.timestampSec === 'number' &&
        Number.isFinite(e.timestampSec) &&
        e.timestampSec >= 0
      ) {
        out.push({
          id: e.id,
          videoId: e.videoId,
          sourceId: e.sourceId,
          mediaVersion: e.mediaVersion,
          productId: typeof e.productId === 'string' ? e.productId : null,
          hook: typeof e.hook === 'string' ? e.hook : '',
          timestampSec: e.timestampSec,
          durationSec:
            typeof e.durationSec === 'number' && e.durationSec > 0 ? e.durationSec : 8,
          createdAt: typeof e.createdAt === 'string' ? e.createdAt : new Date().toISOString(),
        });
        if (out.length >= MAX_TOTAL_PINS) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Adds a pinned moment keyed strictly to (videoId, sourceId, mediaVersion).
 * Deduplicates pins within 0.4s of an existing pin on the same source version.
 */
export function addPinnedMomentRecord(
  current: PinnedVideoMoment[],
  input: {
    videoId: string;
    sourceId: string;
    mediaVersion: string;
    productId: string | null;
    hook: string;
    timestampSec: number;
    durationSec: number;
    nowIso?: string;
  }
): { pins: PinnedVideoMoment[]; created: PinnedVideoMoment; replacedNear: boolean } {
  const ts = clampPinTimestamp(input.timestampSec, input.durationSec);
  const nearIdx = current.findIndex(
    (p) =>
      p.videoId === input.videoId &&
      p.sourceId === input.sourceId &&
      p.mediaVersion === input.mediaVersion &&
      Math.abs(p.timestampSec - ts) <= 0.4
  );

  const created: PinnedVideoMoment = {
    id: `pin-${input.videoId}-${Math.round(ts * 10)}-${Date.now().toString(36)}`,
    videoId: input.videoId,
    sourceId: input.sourceId,
    mediaVersion: input.mediaVersion,
    productId: input.productId,
    hook: input.hook,
    timestampSec: ts,
    durationSec: input.durationSec > 0 ? input.durationSec : 8,
    createdAt: input.nowIso ?? new Date().toISOString(),
  };

  if (nearIdx >= 0) {
    const next = [...current];
    next[nearIdx] = { ...created, id: current[nearIdx].id };
    return { pins: next, created: next[nearIdx], replacedNear: true };
  }

  const sameVideoPins = current.filter(
    (p) =>
      p.videoId === input.videoId &&
      p.sourceId === input.sourceId &&
      p.mediaVersion === input.mediaVersion
  );
  let base = current;
  if (sameVideoPins.length >= MAX_PINS_PER_VIDEO) {
    const oldest = sameVideoPins[sameVideoPins.length - 1];
    base = current.filter((p) => p.id !== oldest.id);
  }

  return {
    pins: [created, ...base].slice(0, MAX_TOTAL_PINS),
    created,
    replacedNear: false,
  };
}

/**
 * Returns only pins valid for the exact (videoId, sourceId, mediaVersion) so
 * changing a video's media asset NEVER applies stale timestamps!
 */
export function filterPinsForMediaSource(
  pins: PinnedVideoMoment[],
  videoId: string,
  sourceId: string,
  mediaVersion: string
): PinnedVideoMoment[] {
  return pins
    .filter(
      (p) =>
        p.videoId === videoId &&
        p.sourceId === sourceId &&
        p.mediaVersion === mediaVersion
    )
    .sort((a, b) => a.timestampSec - b.timestampSec);
}

/**
 * Removes a single pin and returns the removed entry for Undo.
 */
export function removePinnedMomentById(
  pins: PinnedVideoMoment[],
  pinId: string
): { pins: PinnedVideoMoment[]; removed: PinnedVideoMoment | null } {
  const target = pins.find((p) => p.id === pinId) ?? null;
  if (!target) return { pins, removed: null };
  return {
    pins: pins.filter((p) => p.id !== pinId),
    removed: target,
  };
}

/**
 * Restores a previously removed pin (Undo) without duplicating.
 */
export function restorePinnedMoment(
  pins: PinnedVideoMoment[],
  pin: PinnedVideoMoment
): PinnedVideoMoment[] {
  if (pins.some((p) => p.id === pin.id)) return pins;
  return [pin, ...pins].slice(0, MAX_TOTAL_PINS);
}

/**
 * Toggles like with optional `forceLike` (used by double-tap heart burst, which
 * MUST keep the video liked if already liked; only the explicit heart button unlikes).
 */
export function applyVideoLikeToggle(
  currentLikedIds: string[],
  videoId: string,
  forceLike = false
): { likedIds: string[]; liked: boolean } {
  const exists = currentLikedIds.includes(videoId);
  if (forceLike) {
    if (exists) return { likedIds: currentLikedIds, liked: true };
    return {
      likedIds: [videoId, ...currentLikedIds].slice(0, MAX_LIKED_VIDEOS),
      liked: true,
    };
  }
  if (exists) {
    return {
      likedIds: currentLikedIds.filter((id) => id !== videoId),
      liked: false,
    };
  }
  return {
    likedIds: [videoId, ...currentLikedIds].slice(0, MAX_LIKED_VIDEOS),
    liked: true,
  };
}
