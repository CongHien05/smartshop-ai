// ============================================================
// MEDIA SOURCE MANIFEST (Stage 1 — 3.1 Media Source Integrity)
// Strictly separates technical playback test fixtures from
// product-demo media and tracks source_id, version, hash/size,
// duration, container/codec, audio track, license & attribution.
// ============================================================

import type { MediaAspectRatio, MediaKind, VideoCard } from '../types';

export interface MediaManifestEntry {
  sourceId: string;
  videoId: string;
  mediaVersion: string;
  mediaKind: MediaKind;
  sha256Prefix: string | null;
  byteSize: number;
  container: 'mp4' | 'hls';
  videoCodec: 'h264_avc1' | 'unknown';
  audioCodec: 'aac_mp4a' | 'none';
  hasAudioTrack: boolean;
  fastStart: boolean;
  aspectRatio: MediaAspectRatio;
  resolution: string;
  actualDurationMs: number;
  productIds: string[];
  license: string;
  attribution: string;
  captureSource: 'public_cc_sample' | 'seller_demo_capture' | 'backend_storage_signed';
  annotationSource: 'curated_catalog_spec_only' | 'human_verified_product_clip';
}

export const BUNDLED_FALLBACK_MANIFEST: MediaManifestEntry = {
  sourceId: 'src-bundled-tech-fallback-flower',
  videoId: 'technical-fallback',
  mediaVersion: 'v1-bundled-cc0',
  mediaKind: 'bundled_technical_fallback',
  sha256Prefix: 'size-1128375-faststart',
  byteSize: 1128375,
  container: 'mp4',
  videoCodec: 'h264_avc1',
  audioCodec: 'aac_mp4a',
  hasAudioTrack: true,
  fastStart: true,
  aspectRatio: '16:9',
  resolution: '960x540',
  actualDurationMs: 5050,
  productIds: [],
  license: 'CC0 1.0 Universal (Public Domain Dedication)',
  attribution: 'MDN Interactive Examples — flower.mp4 (bundled asset)',
  captureSource: 'public_cc_sample',
  annotationSource: 'curated_catalog_spec_only',
};

export const DEMO_MEDIA_MANIFEST: Record<string, MediaManifestEntry> = {
  'pulse-anc-night-v1': {
    sourceId: 'src-pulse-anc-night-v1',
    videoId: 'pulse-anc-night-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    mediaKind: 'technical_fixture',
    sha256Prefix: 'size-3740062-pulse3d',
    byteSize: 3740062,
    container: 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: 'aac_mp4a',
    hasAudioTrack: true,
    fastStart: true,
    aspectRatio: '9:16',
    resolution: '720x1280',
    actualDurationMs: 8000,
    productIds: ['prod-01'],
    license: 'SmartShop Pulse Demo (AI still + original 3D animation + synthesized instrumental)',
    attribution: 'Đêm trên phố · SmartShop Sounds (Demo 3D)',
    captureSource: 'public_cc_sample',
    annotationSource: 'curated_catalog_spec_only',
  },
  'pulse-gt5-sunrise-v1': {
    sourceId: 'src-pulse-gt5-sunrise-v1',
    videoId: 'pulse-gt5-sunrise-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    mediaKind: 'technical_fixture',
    sha256Prefix: 'size-4129360-pulse3d',
    byteSize: 4129360,
    container: 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: 'aac_mp4a',
    hasAudioTrack: true,
    fastStart: true,
    aspectRatio: '9:16',
    resolution: '720x1280',
    actualDurationMs: 8000,
    productIds: ['prod-03'],
    license: 'SmartShop Pulse Demo (AI still + original 3D animation + synthesized instrumental)',
    attribution: 'Vạch xuất phát · SmartShop Sounds (Demo 3D)',
    captureSource: 'public_cc_sample',
    annotationSource: 'curated_catalog_spec_only',
  },
  'pulse-mini-creek-v1': {
    sourceId: 'src-pulse-mini-creek-v1',
    videoId: 'pulse-mini-creek-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    mediaKind: 'technical_fixture',
    sha256Prefix: 'size-4568602-pulse3d',
    byteSize: 4568602,
    container: 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: 'aac_mp4a',
    hasAudioTrack: true,
    fastStart: true,
    aspectRatio: '9:16',
    resolution: '720x1280',
    actualDurationMs: 8000,
    productIds: ['prod-09'],
    license: 'SmartShop Pulse Demo (AI still + original 3D animation + synthesized instrumental)',
    attribution: 'Dọc theo con suối · SmartShop Sounds (Demo 3D)',
    captureSource: 'public_cc_sample',
    annotationSource: 'curated_catalog_spec_only',
  },
  'vid-01': {
    sourceId: 'src-tech-bunny-360-10s',
    videoId: 'vid-01',
    mediaVersion: 'v1-tech-fixture',
    mediaKind: 'technical_fixture',
    sha256Prefix: 'size-991017-moov36',
    byteSize: 991017,
    container: 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: 'none',
    hasAudioTrack: false,
    fastStart: true,
    aspectRatio: '16:9',
    resolution: '640x360',
    actualDurationMs: 10000,
    productIds: ['prod-01'],
    license: 'CC-BY 3.0 (Blender Foundation)',
    attribution: 'Big Buck Bunny 360p 10s sample (test-videos.co.uk)',
    captureSource: 'public_cc_sample',
    annotationSource: 'curated_catalog_spec_only',
  },
  'vid-02': {
    sourceId: 'src-tech-flower-5s',
    videoId: 'vid-02',
    mediaVersion: 'v1-tech-fixture',
    mediaKind: 'technical_fixture',
    sha256Prefix: 'size-1128375-moov36',
    byteSize: 1128375,
    container: 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: 'aac_mp4a',
    hasAudioTrack: true,
    fastStart: true,
    aspectRatio: '16:9',
    resolution: '960x540',
    actualDurationMs: 5050,
    productIds: ['prod-02', 'prod-11'],
    license: 'CC0 1.0 Universal',
    attribution: 'MDN Interactive Examples — flower.mp4',
    captureSource: 'public_cc_sample',
    annotationSource: 'curated_catalog_spec_only',
  },
  'vid-03': {
    sourceId: 'src-tech-pexels-3209828',
    videoId: 'vid-03',
    mediaVersion: 'v1-tech-fixture',
    mediaKind: 'technical_fixture',
    sha256Prefix: 'size-937062-moov36',
    byteSize: 937062,
    container: 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: 'none',
    hasAudioTrack: false,
    fastStart: true,
    aspectRatio: '16:9',
    resolution: '640x360',
    actualDurationMs: 13800,
    productIds: ['prod-03'],
    license: 'Pexels License (Free stock)',
    attribution: 'Pexels video #3209828 SD 640x360 25fps',
    captureSource: 'public_cc_sample',
    annotationSource: 'curated_catalog_spec_only',
  },
  'vid-04': {
    sourceId: 'src-tech-jellyfish-360-10s',
    videoId: 'vid-04',
    mediaVersion: 'v1-tech-fixture',
    mediaKind: 'technical_fixture',
    sha256Prefix: 'size-1047059-moov36',
    byteSize: 1047059,
    container: 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: 'none',
    hasAudioTrack: false,
    fastStart: true,
    aspectRatio: '16:9',
    resolution: '640x360',
    actualDurationMs: 10010,
    productIds: ['prod-04'],
    license: 'CC-BY 3.0',
    attribution: 'Jellyfish 360p 10s sample (test-videos.co.uk)',
    captureSource: 'public_cc_sample',
    annotationSource: 'curated_catalog_spec_only',
  },
  'vid-05': {
    sourceId: 'src-tech-sintel-360-10s',
    videoId: 'vid-05',
    mediaVersion: 'v1-tech-fixture',
    mediaKind: 'technical_fixture',
    sha256Prefix: 'size-1047614-moov36',
    byteSize: 1047614,
    container: 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: 'none',
    hasAudioTrack: false,
    fastStart: true,
    aspectRatio: '16:9',
    resolution: '640x360',
    actualDurationMs: 10000,
    productIds: ['prod-06'],
    license: 'CC-BY 3.0 (Blender Foundation)',
    attribution: 'Sintel 360p 10s sample (test-videos.co.uk)',
    captureSource: 'public_cc_sample',
    annotationSource: 'curated_catalog_spec_only',
  },
  'vid-06': {
    sourceId: 'src-tech-flower-5s-v6',
    videoId: 'vid-06',
    mediaVersion: 'v1-tech-fixture',
    mediaKind: 'technical_fixture',
    sha256Prefix: 'size-1128375-moov36',
    byteSize: 1128375,
    container: 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: 'aac_mp4a',
    hasAudioTrack: true,
    fastStart: true,
    aspectRatio: '16:9',
    resolution: '960x540',
    actualDurationMs: 5050,
    productIds: ['prod-09'],
    license: 'CC0 1.0 Universal',
    attribution: 'MDN Interactive Examples — flower.mp4',
    captureSource: 'public_cc_sample',
    annotationSource: 'curated_catalog_spec_only',
  },
};

export function resolveMediaManifest(video: VideoCard): MediaManifestEntry {
  const fromCatalog = DEMO_MEDIA_MANIFEST[video.id];
  if (fromCatalog) return fromCatalog;

  return {
    sourceId: video.source_id ?? `src-${video.id}`,
    videoId: video.id,
    mediaVersion: video.media_version ?? 'v1-backend',
    mediaKind: video.media_kind ?? (video.is_demo_placeholder ? 'technical_fixture' : 'backend_signed'),
    sha256Prefix: null,
    byteSize: 0,
    container: video.playback_url.toLowerCase().includes('.m3u8') ? 'hls' : 'mp4',
    videoCodec: 'h264_avc1',
    audioCodec: video.has_audio_track === false ? 'none' : 'aac_mp4a',
    hasAudioTrack: video.has_audio_track ?? true,
    fastStart: true,
    aspectRatio: video.aspect_ratio ?? '9:16',
    resolution: 'unknown',
    actualDurationMs: video.duration_ms ?? 0,
    productIds: video.product_ids,
    license: video.license ?? 'Authorized Seller Media',
    attribution: video.attribution ?? 'SmartShop Backend Storage',
    captureSource: video.is_demo_placeholder ? 'public_cc_sample' : 'backend_storage_signed',
    annotationSource: video.is_demo_placeholder
      ? 'curated_catalog_spec_only'
      : 'human_verified_product_clip',
  };
}

/**
 * Only genuine 9:16 portrait sources should use cover crop by default.
 * 16:9 technical fixtures use 'contain' to prevent cutting off frame edges.
 */
export function resolveVideoContentFit(aspectRatio: MediaAspectRatio | undefined): 'cover' | 'contain' {
  return aspectRatio === '9:16' ? 'cover' : 'contain';
}

export function isTechnicalPlaybackFixture(videoOrKind: VideoCard | MediaKind | undefined): boolean {
  if (!videoOrKind) return false;
  const kind =
    typeof videoOrKind === 'string'
      ? videoOrKind
      : videoOrKind.media_kind ?? resolveMediaManifest(videoOrKind).mediaKind;
  return kind === 'technical_fixture' || kind === 'bundled_technical_fallback';
}
