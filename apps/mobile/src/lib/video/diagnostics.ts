// ============================================================
// VIDEO DIAGNOSTICS & RESILIENT PLAYBACK SOURCE PLANNING
// Pure TypeScript module (testable without React Native runtime)
// ============================================================

export type VideoSourceType = 'bundled_asset' | 'demo_remote' | 'backend_signed';

export interface SanitizedVideoSource {
  sourceType: VideoSourceType;
  sanitizedHost: string;
  format: 'mp4' | 'hls' | 'local-mp4' | 'unknown';
}

export interface VideoDiagnosticEvent {
  videoId: string;
  sourceType: VideoSourceType;
  sanitizedHost: string;
  format: string;
  playerState: string;
  errorCategory: 'http_or_network' | 'codec_or_format' | 'unknown' | 'none';
  errorMessage: string;
  failedAt: string;
  retryCount: number;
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

export function classifyPlaybackError(message: string): VideoDiagnosticEvent['errorCategory'] {
  const m = message.toLowerCase();
  if (
    m.includes('403') ||
    m.includes('404') ||
    m.includes('http') ||
    m.includes('network') ||
    m.includes('timeout') ||
    m.includes('source error') ||
    m.includes('failed to connect') ||
    m.includes('unable to connect')
  ) {
    return 'http_or_network';
  }
  if (
    m.includes('codec') ||
    m.includes('decoder') ||
    m.includes('format') ||
    m.includes('unrecognized') ||
    m.includes('extractor')
  ) {
    return 'codec_or_format';
  }
  return message ? 'unknown' : 'none';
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
  playerState: string;
  errorMessage?: string;
  retryCount: number;
  platform: string;
  nowIso?: string;
}): VideoDiagnosticEvent {
  const info = sanitizeVideoSourceInfo(params.source, {
    isDemoPlaceholder: params.isDemoPlaceholder,
  });
  const msg = (params.errorMessage ?? '').trim();
  return {
    videoId: params.videoId,
    sourceType: info.sourceType,
    sanitizedHost: info.sanitizedHost,
    format: info.format,
    playerState: params.playerState,
    errorCategory: classifyPlaybackError(msg),
    errorMessage: msg.replace(/https?:\/\/[^\s]+/gi, (u) => {
      try {
        return `https://${new URL(u).hostname}/[redacted]`;
      } catch {
        return '[redacted-url]';
      }
    }),
    failedAt: params.nowIso ?? new Date().toISOString(),
    retryCount: params.retryCount,
    platform: params.platform,
  };
}

export function formatPlaybackErrorForUser(category: VideoDiagnosticEvent['errorCategory']): string {
  if (category === 'http_or_network') {
    return 'Không thể kết nối luồng video từ máy chủ. Hãy kiểm tra mạng hoặc bấm Thử lại.';
  }
  if (category === 'codec_or_format') {
    return 'Định dạng luồng video không tương thích trên thiết bị này.';
  }
  return 'Không thể phát luồng video hiện tại. Bấm Thử lại để tải nguồn phát.';
}
