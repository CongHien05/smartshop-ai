// ============================================================
// SMARTSHOP PULSE — CLEAN 3D DEMO CLIPS REGISTRY (MOBILE / EXPO)
// Strictly Demo-only (AI still + original 3D product animation + instrumental audio).
// NEVER used as TrustLens visual proof or in Real API mode!
// Uses static require() compatible with expo-video VideoSource & ImageSourcePropType.
// ============================================================

import type { ImageSourcePropType } from 'react-native';
import type { VideoSource } from 'expo-video';
import type { VideoCard } from '../types';

export interface PulseClipMetadata {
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
  isEvidence: false;
  demoBadgeLabel: string;
  trustDisclaimer: string;
  videoSource: VideoSource;
  posterSource: ImageSourcePropType;
}

export const PULSE_DEMO_CLIPS: PulseClipMetadata[] = [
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
    isEvidence: false,
    demoBadgeLabel: 'Demo · Minh họa AI & 3D',
    trustDisclaimer:
      'Thông số lấy từ danh mục Demo. Ảnh minh họa AI và mô hình 3D chỉ thể hiện kiểu dáng gần đúng — không phải bằng chứng xác thực thực tế về chống ồn, pin hay phụ kiện.',
    videoSource: require('../../../assets/pulse/anc-night.mp4') as VideoSource,
    posterSource: require('../../../assets/pulse/anc-night.webp') as ImageSourcePropType,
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
    isEvidence: false,
    demoBadgeLabel: 'Demo · Minh họa AI & 3D',
    trustDisclaimer:
      'Thông số lấy từ danh mục Demo. Ảnh minh họa AI và mô hình 3D chỉ thể hiện kiểu dáng gần đúng — không phải bằng chứng xác thực thực tế về kháng nước 5ATM hay thời lượng pin.',
    videoSource: require('../../../assets/pulse/gt5-sunrise.mp4') as VideoSource,
    posterSource: require('../../../assets/pulse/gt5-sunrise.webp') as ImageSourcePropType,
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
    isEvidence: false,
    demoBadgeLabel: 'Demo · Minh họa AI & 3D',
    trustDisclaimer:
      'Thông số lấy từ danh mục Demo. Ảnh minh họa AI và mô hình 3D chỉ thể hiện kiểu dáng gần đúng — không phải bằng chứng xác thực thực tế về chuẩn chống nước IPX7 hay công suất.',
    videoSource: require('../../../assets/pulse/mini-creek.mp4') as VideoSource,
    posterSource: require('../../../assets/pulse/mini-creek.webp') as ImageSourcePropType,
  },
];

export const PULSE_DEMO_VIDEO_CARDS: VideoCard[] = PULSE_DEMO_CLIPS.map((clip, idx) => ({
  id: clip.id,
  caption: clip.hook,
  duration_ms: clip.durationMs,
  published_at: `2026-12-20T0${9 - idx}:00:00Z`,
  shop_id: clip.shopId,
  playback_url: `pulse-local://${clip.id}`,
  product_ids: [clip.productId],
  is_demo_placeholder: true,
  source_id: clip.sourceId,
  media_version: clip.mediaVersion,
  // Marked technical_fixture so TrustLens repository NEVER awards visual_demo 'supported' proof to 3D illustrations!
  media_kind: 'technical_fixture',
  aspect_ratio: '9:16',
  has_audio_track: true,
  license: 'SmartShop Demo Asset (AI still + original 3D animation + synthesized instrumental)',
  attribution: `${clip.track} · SmartShop Sounds`,
}));

export function getPulseClipByVideoId(videoId: string): PulseClipMetadata | null {
  return PULSE_DEMO_CLIPS.find((c) => c.id === videoId) ?? null;
}

export function getPulseClipByProductId(productId: string): PulseClipMetadata | null {
  return PULSE_DEMO_CLIPS.find((c) => c.productId === productId) ?? null;
}

/**
 * Resolves static local VideoSource for Pulse Demo clips (returns null in Real Mode or non-Pulse videos).
 */
export function resolvePulseLocalVideoSource(
  videoId: string,
  isDemoMode: boolean
): VideoSource | null {
  if (!isDemoMode) return null;
  const clip = getPulseClipByVideoId(videoId);
  return clip ? clip.videoSource : null;
}

export function resolvePulsePosterSource(
  videoId: string,
  isDemoMode: boolean
): ImageSourcePropType | null {
  if (!isDemoMode) return null;
  const clip = getPulseClipByVideoId(videoId);
  return clip ? clip.posterSource : null;
}

/**
 * Builds the Demo video feed placing the 3 vertical 9:16 3D Pulse clips first,
 * followed by existing public Demo clips without duplicating IDs.
 * In Real Mode, returns existing videos untouched (NEVER mixes Demo clips into Real feed!).
 */
export function buildPulseAwareFeed(
  baseVideos: VideoCard[],
  isDemoMode: boolean
): VideoCard[] {
  if (!isDemoMode) return baseVideos;
  const seen = new Set<string>();
  const merged: VideoCard[] = [];
  for (const clip of PULSE_DEMO_VIDEO_CARDS) {
    if (!seen.has(clip.id)) {
      seen.add(clip.id);
      merged.push(clip);
    }
  }
  for (const v of baseVideos) {
    if (!seen.has(v.id)) {
      seen.add(v.id);
      merged.push(v);
    }
  }
  return merged;
}
