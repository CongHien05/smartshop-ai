// ============================================================
// SMARTSHOP AI WEB — API v1 ROUTE ALLOWLIST & RELAY NORMALIZER
// Đồng bộ 100% với docs/api/API-DESIGN-v1.0.md & supabase/functions/_shared/router.ts
// ============================================================

import type { ApiErrorBody } from '../types';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type EdgeSurface = 'public' | 'private';

export interface MatchedApiRoute {
  key: string;
  method: HttpMethod;
  surface: EdgeSurface;
  isCheckoutConfirm: boolean;
}

interface RouteDefinition {
  key: string;
  method: HttpMethod;
  pattern: RegExp;
  surface: EdgeSurface;
}

const SEG = '[^/]+';

const APPROVED_ROUTES: readonly RouteDefinition[] = [
  // 7 Public (Guest) routes -> api-v1-public
  { key: 'GET /categories', method: 'GET', pattern: /^\/categories$/, surface: 'public' },
  { key: 'GET /products', method: 'GET', pattern: /^\/products$/, surface: 'public' },
  { key: 'GET /products/{id}', method: 'GET', pattern: new RegExp(`^/products/${SEG}$`), surface: 'public' },
  { key: 'GET /shops/{id}', method: 'GET', pattern: new RegExp(`^/shops/${SEG}$`), surface: 'public' },
  { key: 'GET /videos/feed', method: 'GET', pattern: /^\/videos\/feed$/, surface: 'public' },
  { key: 'GET /videos/{id}/playback', method: 'GET', pattern: new RegExp(`^/videos/${SEG}/playback$`), surface: 'public' },
  { key: 'GET /videos/{id}/products', method: 'GET', pattern: new RegExp(`^/videos/${SEG}/products$`), surface: 'public' },

  // Private routes -> api-v1-private
  { key: 'GET /recommendations', method: 'GET', pattern: /^\/recommendations$/, surface: 'private' },
  { key: 'GET /me', method: 'GET', pattern: /^\/me$/, surface: 'private' },
  { key: 'PATCH /me', method: 'PATCH', pattern: /^\/me$/, surface: 'private' },
  { key: 'GET /seller-applications', method: 'GET', pattern: /^\/seller-applications$/, surface: 'private' },
  { key: 'POST /seller-applications', method: 'POST', pattern: /^\/seller-applications$/, surface: 'private' },

  { key: 'GET /seller/products', method: 'GET', pattern: /^\/seller\/products$/, surface: 'private' },
  { key: 'POST /seller/products', method: 'POST', pattern: /^\/seller\/products$/, surface: 'private' },
  {
    key: 'POST /seller/products/{id}/image-upload-session',
    method: 'POST',
    pattern: new RegExp(`^/seller/products/${SEG}/image-upload-session$`),
    surface: 'private',
  },
  { key: 'PATCH /seller/products/{id}', method: 'PATCH', pattern: new RegExp(`^/seller/products/${SEG}$`), surface: 'private' },

  { key: 'GET /cart', method: 'GET', pattern: /^\/cart$/, surface: 'private' },
  { key: 'PUT /cart', method: 'PUT', pattern: /^\/cart$/, surface: 'private' },
  { key: 'GET /addresses', method: 'GET', pattern: /^\/addresses$/, surface: 'private' },
  { key: 'POST /addresses', method: 'POST', pattern: /^\/addresses$/, surface: 'private' },
  { key: 'PATCH /addresses/{id}', method: 'PATCH', pattern: new RegExp(`^/addresses/${SEG}$`), surface: 'private' },

  { key: 'POST /checkout/quote', method: 'POST', pattern: /^\/checkout\/quote$/, surface: 'private' },
  { key: 'POST /checkout', method: 'POST', pattern: /^\/checkout$/, surface: 'private' },
  { key: 'GET /orders', method: 'GET', pattern: /^\/orders$/, surface: 'private' },
  { key: 'GET /orders/{id}', method: 'GET', pattern: new RegExp(`^/orders/${SEG}$`), surface: 'private' },
  { key: 'PATCH /orders/{id}/cancel', method: 'PATCH', pattern: new RegExp(`^/orders/${SEG}/cancel$`), surface: 'private' },

  { key: 'GET /seller/orders', method: 'GET', pattern: /^\/seller\/orders$/, surface: 'private' },
  { key: 'GET /seller/orders/{id}', method: 'GET', pattern: new RegExp(`^/seller/orders/${SEG}$`), surface: 'private' },
  { key: 'PATCH /seller/orders/{id}', method: 'PATCH', pattern: new RegExp(`^/seller/orders/${SEG}$`), surface: 'private' },

  { key: 'POST /seller/videos/upload-session', method: 'POST', pattern: /^\/seller\/videos\/upload-session$/, surface: 'private' },
  { key: 'POST /seller/videos', method: 'POST', pattern: /^\/seller\/videos$/, surface: 'private' },
  { key: 'GET /seller/videos', method: 'GET', pattern: /^\/seller\/videos$/, surface: 'private' },
  { key: 'PATCH /seller/videos/{id}', method: 'PATCH', pattern: new RegExp(`^/seller/videos/${SEG}$`), surface: 'private' },
  { key: 'DELETE /seller/videos/{id}', method: 'DELETE', pattern: new RegExp(`^/seller/videos/${SEG}$`), surface: 'private' },

  { key: 'POST /ai/chat', method: 'POST', pattern: /^\/ai\/chat$/, surface: 'private' },

  { key: 'GET /admin/seller-applications', method: 'GET', pattern: /^\/admin\/seller-applications$/, surface: 'private' },
  {
    key: 'PATCH /admin/seller-applications/{id}',
    method: 'PATCH',
    pattern: new RegExp(`^/admin/seller-applications/${SEG}$`),
    surface: 'private',
  },
  { key: 'GET /admin/users', method: 'GET', pattern: /^\/admin\/users$/, surface: 'private' },
  {
    key: 'PATCH /admin/content/{id}/visibility',
    method: 'PATCH',
    pattern: new RegExp(`^/admin/content/${SEG}/visibility$`),
    surface: 'private',
  },
  { key: 'GET /products/{id}/reviews', method: 'GET', pattern: new RegExp('^/products/' + SEG + '/reviews$'), surface: 'public' },
  { key: 'POST /products/{id}/reviews', method: 'POST', pattern: new RegExp('^/products/' + SEG + '/reviews$'), surface: 'private' },
  { key: 'GET /admin/reviews', method: 'GET', pattern: /^\/admin\/reviews$/, surface: 'private' },
  { key: 'PATCH /admin/reviews/{id}/visibility', method: 'PATCH', pattern: new RegExp('^/admin/reviews/' + SEG + '/visibility$'), surface: 'private' },
  { key: 'GET /admin/orders', method: 'GET', pattern: /^\/admin\/orders$/, surface: 'private' },
  { key: 'GET /admin/dashboard', method: 'GET', pattern: /^\/admin\/dashboard$/, surface: 'private' },
  { key: 'POST /admin/categories', method: 'POST', pattern: /^\/admin\/categories$/, surface: 'private' },
  { key: 'GET /seller/analytics', method: 'GET', pattern: /^\/seller\/analytics$/, surface: 'private' },
  { key: 'GET /admin/management/users', method: 'GET', pattern: /^\/admin\/management\/users$/, surface: 'private' },
  { key: 'GET /admin/management/shops', method: 'GET', pattern: /^\/admin\/management\/shops$/, surface: 'private' },
  { key: 'GET /admin/management/applications', method: 'GET', pattern: /^\/admin\/management\/applications$/, surface: 'private' },
  { key: 'GET /admin/management/orders', method: 'GET', pattern: /^\/admin\/management\/orders$/, surface: 'private' },
  { key: 'GET /admin/management/products', method: 'GET', pattern: /^\/admin\/management\/products$/, surface: 'private' },
  { key: 'GET /admin/management/videos', method: 'GET', pattern: /^\/admin\/management\/videos$/, surface: 'private' },
  { key: 'GET /admin/management/reviews', method: 'GET', pattern: /^\/admin\/management\/reviews$/, surface: 'private' },
  { key: 'GET /admin/management/audit', method: 'GET', pattern: /^\/admin\/management\/audit$/, surface: 'private' },
  { key: 'GET /admin/management/orders/{id}', method: 'GET', pattern: new RegExp(`^/admin/management/orders/${SEG}$`), surface: 'private' },
  { key: 'PATCH /admin/management/users/{id}/suspension', method: 'PATCH', pattern: new RegExp(`^/admin/management/users/${SEG}/suspension$`), surface: 'private' },
];

/** Chuẩn hóa và từ chối path traversal / ký tự nguy hiểm trước khi đối chiếu allowlist. */
export function sanitizeRouteSegments(segments: readonly string[]): string | null {
  if (!Array.isArray(segments) || segments.length === 0) return null;
  const cleaned: string[] = [];
  for (const raw of segments) {
    if (typeof raw !== 'string' || raw.length === 0) return null;
    if (raw === '.' || raw === '..' || raw.includes('\\') || raw.includes('/')) return null;
    let decoded: string;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return null;
    }
    if (
      decoded === '.' ||
      decoded === '..' ||
      decoded.includes('/') ||
      decoded.includes('\\') ||
      decoded.includes('\0')
    ) {
      return null;
    }
    cleaned.push(encodeURIComponent(decoded));
  }
  return `/${cleaned.join('/')}`;
}

export function matchApiV1Route(method: string, sanitizedPath: string): MatchedApiRoute | null {
  const upper = method.toUpperCase() as HttpMethod;
  const found = APPROVED_ROUTES.find((r) => r.method === upper && r.pattern.test(sanitizedPath));
  if (!found) return null;
  return {
    key: found.key,
    method: found.method,
    surface: found.surface,
    isCheckoutConfirm: found.key === 'POST /checkout',
  };
}

/** Chỉ cho phép origin Supabase hợp lệ hoặc loopback cục bộ khi chạy test, ngăn rò token ra đích ngoài. */
export function parseTrustedSupabaseOrigin(rawUrl: string | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
  if (parsed.pathname !== '/' && parsed.pathname !== '') return null;

  const isHostedSupabase =
    parsed.protocol === 'https:' && /^[a-z0-9]{20}\.supabase\.co$/i.test(parsed.hostname);
  const isLocalLoopback =
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');

  if (!isHostedSupabase && !isLocalLoopback) return null;
  return parsed.origin;
}

export function buildUpstreamEdgeUrl(
  trustedOrigin: string,
  surface: EdgeSurface,
  sanitizedPath: string,
  search: string
): string {
  const fnName = surface === 'public' ? 'api-v1-public' : 'api-v1-private';
  const qs = search ? (search.startsWith('?') ? search : `?${search}`) : '';
  return `${trustedOrigin}/functions/v1/${fnName}${sanitizedPath}${qs}`;
}

export function normalizeRelayError(
  status: number,
  parsedBody: unknown,
  requestId: string,
  options?: { isCheckoutConfirm?: boolean; isTimeout?: boolean }
): ApiErrorBody {
  if (
    parsedBody &&
    typeof parsedBody === 'object' &&
    'error' in parsedBody &&
    parsedBody.error &&
    typeof parsedBody.error === 'object'
  ) {
    const errObj = parsedBody.error as Record<string, unknown>;
    if (typeof errObj.code === 'string' && typeof errObj.message === 'string') {
      return {
        code: errObj.code,
        message: errObj.message,
        request_id: typeof errObj.request_id === 'string' ? errObj.request_id : requestId,
      };
    }
  }

  if (options?.isCheckoutConfirm && (options.isTimeout || status === 502 || status === 503 || status === 504)) {
    return {
      code: 'CHECKOUT_OUTCOME_UNKNOWN',
      message: 'Chưa xác định được kết quả đặt hàng do mất phản hồi từ máy chủ. Vui lòng kiểm tra đơn hàng trước khi thử lại.',
      request_id: requestId,
    };
  }

  if (status === 401) {
    return {
      code: 'UNAUTHENTICATED',
      message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
      request_id: requestId,
    };
  }
  if (status === 403) {
    return {
      code: 'FORBIDDEN',
      message: 'Bạn không có quyền thực hiện thao tác này.',
      request_id: requestId,
    };
  }
  if (status === 404) {
    return {
      code: 'NOT_FOUND',
      message: 'Không tìm thấy tài nguyên hoặc đường dẫn API yêu cầu.',
      request_id: requestId,
    };
  }
  if (status === 413) {
    return {
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Dữ liệu gửi lên vượt quá kích thước cho phép.',
      request_id: requestId,
    };
  }
  if (status === 429) {
    return {
      code: 'RATE_LIMITED',
      message: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
      request_id: requestId,
    };
  }
  if (status >= 500 || status === 0) {
    return {
      code: 'SERVICE_UNAVAILABLE',
      message: 'Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau.',
      request_id: requestId,
    };
  }
  return {
    code: 'VALIDATION_ERROR',
    message: 'Yêu cầu không hợp lệ.',
    request_id: requestId,
  };
}

export function describeApiError(error: { code: string; message?: string }): string {
  const map: Record<string, string> = {
    AUTH_INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
    AUTH_INPUT_INVALID: error.message || 'Thông tin xác thực chưa hợp lệ.',
    AUTH_RECOVERY_INVALID: 'Liên kết khôi phục không hợp lệ, đã được sử dụng hoặc đã hết hạn.',
    AUTH_REVOCATION_UNCONFIRMED:
      'Đã xóa phiên cục bộ, nhưng chưa xác nhận thu hồi phiên trên máy chủ.',
    AUTH_UNAVAILABLE: error.message || 'Dịch vụ xác thực tạm thời không khả dụng. Vui lòng thử lại.',
    UNAUTHENTICATED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    FORBIDDEN: error.message || 'Bạn không có quyền thực hiện thao tác này.',
    NOT_FOUND: 'Không tìm thấy dữ liệu yêu cầu.',
    VALIDATION_ERROR: error.message || 'Dữ liệu gửi lên chưa hợp lệ.',
    APPLICATION_PENDING: 'Bạn đã có đơn đăng ký Seller đang chờ xét duyệt.',
    ALREADY_SELLER: 'Tài khoản của bạn đã có quyền Người bán.',
    RATE_LIMITED: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
    NETWORK_UNAVAILABLE: 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.',
    TIMEOUT: 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.',
    SERVICE_UNAVAILABLE: error.message || 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.',
  };
  return map[error.code] ?? error.message ?? 'Đã xảy ra lỗi. Vui lòng thử lại.';
}
