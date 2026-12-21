// ============================================================
// SMARTSHOP PULSE — WEB MEDIA & PIN / LIKE ENGINE (V7.3)
// Strictly Demo-only for the 3 local 3D MP4/WebP clips in /demo-pulse/.
// NEVER used as TrustLens proof or injected into Real API mode!
// ============================================================

import type { VideoCard } from '../types';

export interface WebPulseClipMeta {
  id: string;
  productId: string;
  shopId: string;
  hook: string;
  track: string;
  tint: string;
  shortTitle: string;
  alt: string;
  durationMs: number;
  sourceId: string;
  mediaVersion: string;
  videoUrl: string;
  posterUrl: string;
  isEvidence: false;
  demoBadgeLabel: string;
  trustDisclaimer: string;
}

export const WEB_PULSE_DEMO_CLIPS: WebPulseClipMeta[] = [
  {
    id: 'pulse-anc-night-v1',
    productId: 'prod-01',
    shopId: 'shop-01',
    hook: 'Bật nhạc. Tắt phố.',
    track: 'Đêm trên phố',
    tint: '#123c52',
    shortTitle: 'Tai nghe ANC Pro X1',
    alt: 'Một cô gái mặc áo khoác đỏ đeo tai nghe đen giữa ánh đèn thành phố. Tiếp theo là tai nghe xoay trên nền xanh.',
    durationMs: 8000,
    sourceId: 'src-pulse-anc-night-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    videoUrl: '/demo-pulse/anc-night.mp4',
    posterUrl: '/demo-pulse/anc-night.webp',
    isEvidence: false,
    demoBadgeLabel: 'Demo · Minh họa AI & 3D',
    trustDisclaimer:
      'Thông số lấy từ danh mục Demo. Ảnh minh họa AI và mô hình 3D chỉ thể hiện kiểu dáng gần đúng — không phải bằng chứng xác thực thực tế về chống ồn, pin hay phụ kiện.',
  },
  {
    id: 'pulse-gt5-sunrise-v1',
    productId: 'prod-03',
    shopId: 'shop-01',
    hook: 'Đón nhịp ban mai.',
    track: 'Vạch xuất phát',
    tint: '#60351e',
    shortTitle: 'SmartBand GT5',
    alt: 'Đồng hồ tròn dây đen trên cổ tay một người chạy bộ dưới nắng. Tiếp theo là mô hình đồng hồ xoay.',
    durationMs: 8000,
    sourceId: 'src-pulse-gt5-sunrise-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    videoUrl: '/demo-pulse/gt5-sunrise.mp4',
    posterUrl: '/demo-pulse/gt5-sunrise.webp',
    isEvidence: false,
    demoBadgeLabel: 'Demo · Minh họa AI & 3D',
    trustDisclaimer:
      'Thông số lấy từ danh mục Demo. Ảnh minh họa AI và mô hình 3D chỉ thể hiện kiểu dáng gần đúng — không phải bằng chứng xác thực thực tế về kháng nước 5ATM hay pin.',
  },
  {
    id: 'pulse-mini-creek-v1',
    productId: 'prod-09',
    shopId: 'shop-01',
    hook: 'Ra ngoài. Mở nhạc.',
    track: 'Dọc theo con suối',
    tint: '#364121',
    shortTitle: 'Loa Bluetooth Mini',
    alt: 'Loa xanh đặt trên tảng đá cạnh suối. Tiếp theo là mô hình loa vỏ dệt xoay trên nền xanh lá.',
    durationMs: 8000,
    sourceId: 'src-pulse-mini-creek-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    videoUrl: '/demo-pulse/mini-creek.mp4',
    posterUrl: '/demo-pulse/mini-creek.webp',
    isEvidence: false,
    demoBadgeLabel: 'Demo · Minh họa AI & 3D',
    trustDisclaimer:
      'Thông số lấy từ danh mục Demo. Ảnh minh họa AI và mô hình 3D chỉ thể hiện kiểu dáng gần đúng — không phải bằng chứng xác thực thực tế về chuẩn chống nước IPX7 hay công suất.',
  },
];

export const WEB_PULSE_DEMO_VIDEO_CARDS: VideoCard[] = WEB_PULSE_DEMO_CLIPS.map((c, idx) => ({
  id: c.id,
  caption: c.hook,
  duration_ms: c.durationMs,
  published_at: `2026-12-20T0${9 - idx}:00:00Z`,
  shop_id: c.shopId,
}));

export function getWebPulseClip(videoId: string): WebPulseClipMeta | null {
  return WEB_PULSE_DEMO_CLIPS.find((c) => c.id === videoId) ?? null;
}

export function getWebPulseClipByProductId(productId: string): WebPulseClipMeta | null {
  return WEB_PULSE_DEMO_CLIPS.find((c) => c.productId === productId) ?? null;
}

/**
 * Builds the Web Demo Video Feed:
 * 1) Places the 3 vertical 9:16 3D Pulse clips first (strictly Demo mode).
 * 2) Appends existing public Demo videos while excluding hidden/non-public seller clips (e.g. vid-06 with is_public=false).
 * 3) In Real Mode, returns baseVideos untouched (ZERO Demo injection!).
 */
export function buildWebPulseFeed(params: {
  baseVideos: VideoCard[];
  hiddenVideoIds?: string[];
  isDemoMode: boolean;
}): VideoCard[] {
  const hidden = new Set(params.hiddenVideoIds ?? []);
  const filteredBase = params.baseVideos.filter((v) => !hidden.has(v.id));
  if (!params.isDemoMode) return filteredBase;

  const seen = new Set<string>();
  const out: VideoCard[] = [];
  for (const card of WEB_PULSE_DEMO_VIDEO_CARDS) {
    if (!seen.has(card.id)) {
      seen.add(card.id);
      out.push(card);
    }
  }
  for (const v of filteredBase) {
    if (!seen.has(v.id)) {
      seen.add(v.id);
      out.push(v);
    }
  }
  return out;
}

// ---------- Personal Likes & Pinned Moments (Scoped by mode + accountId) ----------

export interface WebPinnedMoment {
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

export const WEB_MAX_PINS_PER_VIDEO = 5;
export const WEB_MAX_TOTAL_PINS = 30;
export const WEB_MAX_LIKED_VIDEOS = 60;

export function buildWebPulseLikesKey(mode: 'demo' | 'real', accountId: string): string {
  return `smartshop.pulse.likes.v1.${mode}.${accountId || 'guest'}`;
}

export function buildWebPulsePinsKey(mode: 'demo' | 'real', accountId: string): string {
  return `smartshop.pulse.pins.v1.${mode}.${accountId || 'guest'}`;
}

export function formatPulseClock(sec: number): string {
  const safe = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function clampPinSec(sec: number, durationSec: number): number {
  if (!Number.isFinite(sec) || sec < 0) return 0;
  const dur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 8;
  return Math.round(Math.min(sec, Math.max(0, dur - 0.05)) * 10) / 10;
}

export function parseStoredWebLikes(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of arr) {
      if (typeof item === 'string' && item.trim() && !seen.has(item)) {
        seen.add(item);
        out.push(item);
        if (out.length >= WEB_MAX_LIKED_VIDEOS) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function parseStoredWebPins(raw: string | null): WebPinnedMoment[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const out: WebPinnedMoment[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Partial<WebPinnedMoment>;
      if (
        typeof p.id === 'string' &&
        typeof p.videoId === 'string' &&
        typeof p.sourceId === 'string' &&
        typeof p.mediaVersion === 'string' &&
        typeof p.timestampSec === 'number' &&
        Number.isFinite(p.timestampSec) &&
        p.timestampSec >= 0
      ) {
        out.push({
          id: p.id,
          videoId: p.videoId,
          sourceId: p.sourceId,
          mediaVersion: p.mediaVersion,
          productId: typeof p.productId === 'string' ? p.productId : null,
          hook: typeof p.hook === 'string' ? p.hook : '',
          timestampSec: p.timestampSec,
          durationSec: typeof p.durationSec === 'number' && p.durationSec > 0 ? p.durationSec : 8,
          createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
        });
        if (out.length >= WEB_MAX_TOTAL_PINS) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function addWebPinnedMoment(
  current: WebPinnedMoment[],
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
): { pins: WebPinnedMoment[]; created: WebPinnedMoment; replacedNear: boolean } {
  const ts = clampPinSec(input.timestampSec, input.durationSec);
  const nearIdx = current.findIndex(
    (p) =>
      p.videoId === input.videoId &&
      p.sourceId === input.sourceId &&
      p.mediaVersion === input.mediaVersion &&
      Math.abs(p.timestampSec - ts) <= 0.4
  );

  const created: WebPinnedMoment = {
    id: `wpin-${input.videoId}-${Math.round(ts * 10)}-${Date.now().toString(36)}`,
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

  const sameVideo = current.filter(
    (p) =>
      p.videoId === input.videoId &&
      p.sourceId === input.sourceId &&
      p.mediaVersion === input.mediaVersion
  );
  let base = current;
  if (sameVideo.length >= WEB_MAX_PINS_PER_VIDEO) {
    const oldest = sameVideo[sameVideo.length - 1];
    base = current.filter((p) => p.id !== oldest.id);
  }
  return {
    pins: [created, ...base].slice(0, WEB_MAX_TOTAL_PINS),
    created,
    replacedNear: false,
  };
}

export function filterWebPinsForSource(
  pins: WebPinnedMoment[],
  videoId: string,
  sourceId: string,
  mediaVersion: string
): WebPinnedMoment[] {
  return pins
    .filter(
      (p) =>
        p.videoId === videoId &&
        p.sourceId === sourceId &&
        p.mediaVersion === mediaVersion
    )
    .sort((a, b) => a.timestampSec - b.timestampSec);
}

export function toggleWebVideoLike(
  current: string[],
  videoId: string,
  forceLike = false
): { likedIds: string[]; liked: boolean } {
  const exists = current.includes(videoId);
  if (forceLike) {
    return exists
      ? { likedIds: current, liked: true }
      : { likedIds: [videoId, ...current].slice(0, WEB_MAX_LIKED_VIDEOS), liked: true };
  }
  if (exists) {
    return { likedIds: current.filter((id) => id !== videoId), liked: false };
  }
  return { likedIds: [videoId, ...current].slice(0, WEB_MAX_LIKED_VIDEOS), liked: true };
}
