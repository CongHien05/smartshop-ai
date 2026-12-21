// ============================================================
// VIDEO DIAGNOSTICS & BOUNDED RETRY STRATEGY
// Pure TypeScript module (testable without React Native runtime)
// Never logs signed URL queries, auth tokens, or PII.
// ============================================================

import type { MediaKind } from '../types';

export type VideoSourceType = 'bundled_asset' | 'demo_remote' | 'backend_signed';

export type PlaybackErrorCategory =
  | 'http_403_expired'
  | 'http_404_not_found'
  | 'http_5xx_server'
  | 'network_timeout'
  | 'http_or_network'
  | 'codec_or_format'
  | 'decoder_or_render'
  | 'unknown'
  | 'none';

export interface SanitizedVideoSource {
  sourceType: VideoSourceType;
  sanitizedHost: string;
  format: 'mp4' | 'hls' | 'local-mp4' | 'unknown';
}

export interface VideoDiagnosticEvent {
  videoId: string;
  mediaKind: MediaKind;
  sourceId?: string;
  sourceType: VideoSourceType;
  sanitizedHost: string;
  format: string;
  playerState: string;
  errorCategory: PlaybackErrorCategory;
  errorMessage: string;
  failedAt: string;
  retryCount: number;
  requestId?: string;
  platform: string;
}

export function sanitizeVideoSourceInfo(
  source: string | number | null | undefined,
  options?: { isDemoPlaceholder?: boolean }
): SanitizedVideoSource {
  if (typeof source === 'number') {
    return {
      sourceType: 'bundled_asset',
      sanitizedHost: 'app-bundle-asset',
      format: 'local-mp4',
    };
  }

  if (typeof source !== 'string' || !source.trim()) {
    return {
      sourceType: options?.isDemoPlaceholder ? 'demo_remote' : 'backend_signed',
      sanitizedHost: 'empty',
      format: 'unknown',
    };
  }

  const trimmed = source.trim();
  let host = 'unknown-host';
  let pathLower = trimmed.toLowerCase();

  try {
    const parsed = new URL(trimmed);
    host = parsed.hostname || 'unknown-host';
    pathLower = parsed.pathname.toLowerCase();
  } catch {
    const withoutQuery = trimmed.split('?')[0].split('#')[0];
    const parts = withoutQuery.replace(/^https?:\/\//i, '').split('/');
    host = parts[0] || 'local-or-invalid';
    pathLower = withoutQuery.toLowerCase();
  }

  const hasSignedQuery = /[?&](token|sig|signature|expires|x-amz-|policy)=/i.test(trimmed);
  const sourceType: VideoSourceType =
    options?.isDemoPlaceholder && !hasSignedQuery ? 'demo_remote' : 'backend_signed';

  const format: SanitizedVideoSource['format'] = pathLower.endsWith('.m3u8')
    ? 'hls'
    : pathLower.endsWith('.mp4')
      ? 'mp4'
      : 'unknown';

  return {
    sourceType,
    sanitizedHost: host,
    format,
  };
}

export function classifyPlaybackError(message: string): PlaybackErrorCategory {
  const m = message.toLowerCase();
  if (!m.trim()) return 'none';

  if (m.includes('403') || m.includes('expired') || m.includes('accessdenied') || m.includes('forbidden')) {
    return 'http_403_expired';
  }
  if (m.includes('404') || m.includes('not found')) {
    return 'http_404_not_found';
  }
  if (/\b5\d\d\b/.test(m) || m.includes('502') || m.includes('503') || m.includes('504') || m.includes('server error')) {
    return 'http_5xx_server';
  }
  if (m.includes('timeout') || m.includes('timed out') || m.includes('aborterror')) {
    return 'network_timeout';
  }
  if (
    m.includes('http') ||
    m.includes('network') ||
    m.includes('source error') ||
    m.includes('failed to connect') ||
    m.includes('unable to connect') ||
    m.includes('err_aborted')
  ) {
    return 'http_or_network';
  }
  if (
    m.includes('codec') ||
    m.includes('format') ||
    m.includes('unrecognized') ||
    m.includes('extractor') ||
    m.includes('mime')
  ) {
    return 'codec_or_format';
  }
  if (m.includes('decoder') || m.includes('surface') || m.includes('render') || m.includes('exo')) {
    return 'decoder_or_render';
  }
  return 'unknown';
}

export function shouldAutoRetryErrorCategory(category: PlaybackErrorCategory): boolean {
  return (
    category === 'network_timeout' ||
    category === 'http_5xx_server' ||
    category === 'http_or_network'
  );
}

/**
 * Computes bounded exponential backoff in ms with deterministic jitter fraction (0..1).
 */
export function computeRetryBackoffMs(
  retryIndex: number,
  options?: { baseMs?: number; maxMs?: number; jitterSeed?: number }
): number {
  const baseMs = options?.baseMs ?? 600;
  const maxMs = options?.maxMs ?? 2400;
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, retryIndex)));
  const jitterFrac = Math.min(1, Math.max(0, options?.jitterSeed ?? 0.2));
  const jitter = Math.round(exp * 0.25 * jitterFrac);
  return Math.min(maxMs, exp + jitter);
}

export function shouldFallbackToBundledDemo(params: {
  isDemoPlaceholder: boolean;
  alreadyUsingFallback: boolean;
  hasBundledFallback: boolean;
}): boolean {
  return params.isDemoPlaceholder && !params.alreadyUsingFallback && params.hasBundledFallback;
}

export function createVideoDiagnosticEvent(params: {
  videoId: string;
  source: string | number | null | undefined;
  isDemoPlaceholder?: boolean;
  mediaKind?: MediaKind;
  sourceId?: string;
  playerState: string;
  errorMessage?: string;
  retryCount: number;
  requestId?: string;
  platform: string;
  nowIso?: string;
}): VideoDiagnosticEvent {
  const info = sanitizeVideoSourceInfo(params.source, {
    isDemoPlaceholder: params.isDemoPlaceholder,
  });
  const msg = (params.errorMessage ?? '').trim();
  const safeMsg = msg.replace(/https?:\/\/[^\s]+/gi, (u) => {
    try {
      return `https://${new URL(u).hostname}/[redacted]`;
    } catch {
      return '[redacted-url]';
    }
  });

  return {
    videoId: params.videoId,
    mediaKind:
      params.mediaKind ?? (params.isDemoPlaceholder ? 'technical_fixture' : 'backend_signed'),
    sourceId: params.sourceId,
    sourceType: info.sourceType,
    sanitizedHost: info.sanitizedHost,
    format: info.format,
    playerState: params.playerState,
    errorCategory: classifyPlaybackError(safeMsg),
    errorMessage: safeMsg,
    failedAt: params.nowIso ?? new Date().toISOString(),
    retryCount: params.retryCount,
    requestId: params.requestId,
    platform: params.platform,
  };
}

export function formatPlaybackErrorForUser(category: PlaybackErrorCategory): string {
  switch (category) {
    case 'http_403_expired':
      return 'Liên kết phát video đã hết hạn hoặc bị từ chối quyền truy cập.';
    case 'http_404_not_found':
      return 'Không tìm thấy nguồn phát video trên máy chủ.';
    case 'http_5xx_server':
      return 'Máy chủ phát video đang tạm quá tải. Vui lòng thử lại.';
    case 'network_timeout':
      return 'Hết thời gian tải luồng video. Kiểm tra mạng và bấm Thử lại.';
    case 'http_or_network':
      return 'Không thể kết nối luồng video từ máy chủ. Hãy kiểm tra mạng hoặc bấm Thử lại.';
    case 'codec_or_format':
      return 'Định dạng luồng video không tương thích trên thiết bị này.';
    case 'decoder_or_render':
      return 'Bộ giải mã video trên thiết bị gặp sự cố khi dựng khung hình.';
    default:
      return 'Không thể phát luồng video hiện tại. Bấm Thử lại để tải nguồn phát.';
  }
}
