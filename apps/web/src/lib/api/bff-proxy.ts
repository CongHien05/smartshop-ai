// ============================================================
// SMARTSHOP AI WEB — BFF /api/v1 PROXY CORE (T002)
// Thuần TypeScript/Web Fetch API để kiểm thử 100% bằng node:test
// ============================================================

import { randomUUID } from 'node:crypto';
import {
  buildUpstreamEdgeUrl,
  matchApiV1Route,
  normalizeRelayError,
  sanitizeRouteSegments,
} from './routing';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_HEADER_NAME,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  buildClearSessionCookieSpecs,
  buildSessionCookieSpecs,
  isJwtExpiringSoon,
  isSecureRequest,
  verifyCsrfDoubleSubmit,
  verifySameOriginRequest,
  type CookieSerializeOptions,
} from '../auth/cookie-config';
import {
  readWebSupabaseConfig,
  refreshServerSession,
  type ServerAuthDeps,
} from '../auth/supabase-server';

export const PROXY_UPSTREAM_TIMEOUT_MS = 14_000;
export const MAX_PROXY_BODY_BYTES = 65_536;

export interface ProxyCookieBag {
  get(name: string): string | undefined;
}

export interface BffProxyDeps extends ServerAuthDeps {
  nowMs?: () => number;
}

export interface BffProxyOutcome {
  status: number;
  headers: Record<string, string>;
  bodyText: string | null;
  setCookies: CookieSerializeOptions[];
}

function jsonErrorOutcome(
  status: number,
  code: string,
  message: string,
  requestId: string,
  setCookies: CookieSerializeOptions[] = [],
  retryAfter?: string | null
): BffProxyOutcome {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Request-Id': requestId,
  };
  if (retryAfter) {
    headers['Retry-After'] = retryAfter;
  }
  return {
    status,
    headers,
    bodyText: JSON.stringify({
      error: {
        code,
        message,
        request_id: requestId,
      },
    }),
    setCookies,
  };
}

export async function executeApiV1Proxy(params: {
  request: Request;
  routeSegments: readonly string[];
  cookies: ProxyCookieBag;
  deps?: BffProxyDeps;
}): Promise<BffProxyOutcome> {
  const { request, routeSegments, cookies, deps } = params;
  const env = deps?.env ?? process.env;
  const fetchFn = deps?.fetchFn ?? fetch;
  const timeoutMs = deps?.timeoutMs ?? PROXY_UPSTREAM_TIMEOUT_MS;
  const nowMs = deps?.nowMs ?? (() => Date.now());
  const requestId = randomUUID();
  const method = request.method.toUpperCase();
  const secure = isSecureRequest(request.url, env.NODE_ENV);

  // 1. Kiểm tra Same-Origin cho mọi request (chặn cross-site & Origin lạ)
  const sameOriginOk = verifySameOriginRequest({
    method,
    requestUrl: request.url,
    headers: request.headers,
    allowedOriginsEnv: env.SMARTSHOP_ALLOWED_ORIGINS,
  });
  if (!sameOriginOk) {
    return jsonErrorOutcome(
      403,
      'FORBIDDEN',
      'Nguồn gốc yêu cầu (Origin) không được phép truy cập API.',
      requestId
    );
  }

  // 2. Kiểm tra CSRF Double-Submit cho thao tác thay đổi dữ liệu
  const isStateChanging =
    method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
  if (isStateChanging) {
    const csrfCookie = cookies.get(CSRF_TOKEN_COOKIE);
    const csrfHeader = request.headers.get(CSRF_HEADER_NAME);
    if (!verifyCsrfDoubleSubmit(csrfCookie, csrfHeader)) {
      return jsonErrorOutcome(
        403,
        'FORBIDDEN',
        'Thiếu hoặc sai mã bảo vệ CSRF. Vui lòng tải lại trang và thử lại.',
        requestId
      );
    }
  }

  // 3. Rà allowlist đường dẫn & phương thức trước khi chạm tới cấu hình hay upstream
  const sanitizedPath = sanitizeRouteSegments(routeSegments);
  if (!sanitizedPath) {
    return jsonErrorOutcome(
      404,
      'NOT_FOUND',
      'Đường dẫn API không hợp lệ hoặc nằm ngoài danh sách cho phép.',
      requestId
    );
  }

  const matched = matchApiV1Route(method, sanitizedPath);
  if (!matched) {
    return jsonErrorOutcome(
      404,
      'NOT_FOUND',
      'Endpoint không tồn tại trên bề mặt API v1.',
      requestId
    );
  }

  // 4. Kiểm tra cấu hình đích Supabase tin cậy
  const config = readWebSupabaseConfig(env);
  if (!config) {
    return jsonErrorOutcome(
      503,
      'SERVICE_UNAVAILABLE',
      'API backend chưa được cấu hình hợp lệ (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
      requestId
    );
  }

  // 5. Đọc và giới hạn kích thước body cho thao tác ghi
  let rawBodyBuffer: Uint8Array | undefined;
  if (method !== 'GET' && method !== 'DELETE') {
    const contentLength = Number(request.headers.get('content-length') ?? '0');
    if (Number.isFinite(contentLength) && contentLength > MAX_PROXY_BODY_BYTES) {
      return jsonErrorOutcome(
        413,
        'PAYLOAD_TOO_LARGE',
        'Kích thước yêu cầu vượt giới hạn cho phép.',
        requestId
      );
    }
    const ab = await request.arrayBuffer();
    if (ab.byteLength > MAX_PROXY_BODY_BYTES) {
      return jsonErrorOutcome(
        413,
        'PAYLOAD_TOO_LARGE',
        'Kích thước yêu cầu vượt giới hạn cho phép.',
        requestId
      );
    }
    if (ab.byteLength > 0) {
      rawBodyBuffer = new Uint8Array(ab);
    }
  }

  // 6. Chuẩn bị thông tin phiên cho bề mặt private (tự động refresh nếu access token sắp/đã hết hạn)
  const pendingCookies: CookieSerializeOptions[] = [];
  let accessToken = cookies.get(ACCESS_TOKEN_COOKIE);
  const refreshToken = cookies.get(REFRESH_TOKEN_COOKIE);
  let refreshedAlready = false;

  if (matched.surface === 'private') {
    if ((!accessToken || isJwtExpiringSoon(accessToken, 30, nowMs())) && refreshToken) {
      const refreshed = await refreshServerSession(refreshToken, deps);
      refreshedAlready = true;
      if (refreshed.ok) {
        accessToken = refreshed.data.session.access_token;
        pendingCookies.push(...buildSessionCookieSpecs(refreshed.data.session, secure));
      } else if (refreshed.error.code === 'AUTH_INVALID_CREDENTIALS') {
        return jsonErrorOutcome(
          401,
          'UNAUTHENTICATED',
          'Phiên đăng nhập đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.',
          requestId,
          buildClearSessionCookieSpecs(secure)
        );
      } else if (!accessToken) {
        return jsonErrorOutcome(
          refreshed.error.status,
          refreshed.error.code === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'SERVICE_UNAVAILABLE',
          refreshed.error.message,
          requestId
        );
      }
    }

    if (!accessToken) {
      return jsonErrorOutcome(
        401,
        'UNAUTHENTICATED',
        'Vui lòng đăng nhập để thực hiện thao tác này.',
        requestId
      );
    }
  }

  const reqUrl = new URL(request.url);
  const upstreamUrl = buildUpstreamEdgeUrl(
    config.supabaseOrigin,
    matched.surface,
    sanitizedPath,
    reqUrl.search
  );

  const callUpstream = async (bearerToken?: string): Promise<Response> => {
    const upstreamHeaders: Record<string, string> = {
      apikey: config.publishableKey,
      Accept: 'application/json',
    };
    // Chỉ đính kèm JWT người dùng cho route private, route public luôn chạy dưới ngữ cảnh Guest
    if (matched.surface === 'private' && bearerToken) {
      upstreamHeaders.Authorization = `Bearer ${bearerToken}`;
    }
    const contentType = request.headers.get('content-type');
    if (rawBodyBuffer && contentType) {
      upstreamHeaders['Content-Type'] = contentType;
    } else if (rawBodyBuffer) {
      upstreamHeaders['Content-Type'] = 'application/json';
    }
    const idempotencyKey = request.headers.get('idempotency-key');
    if (idempotencyKey) {
      upstreamHeaders['Idempotency-Key'] = idempotencyKey;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    request.signal?.addEventListener('abort', () => controller.abort());
    try {
      return await fetchFn(upstreamUrl, {
        method,
        headers: upstreamHeaders,
        body: rawBodyBuffer ? Buffer.from(rawBodyBuffer) : undefined,
        redirect: 'error',
        cache: 'no-store',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let upstreamRes = await callUpstream(accessToken);

    // Nếu private trả 401 và chưa thử refresh, thử refresh đúng 1 lần (KHÔNG tự gửi lại POST /checkout theo API §2.1)
    if (
      matched.surface === 'private' &&
      upstreamRes.status === 401 &&
      !refreshedAlready &&
      !matched.isCheckoutConfirm &&
      refreshToken
    ) {
      const refreshed = await refreshServerSession(refreshToken, deps);
      if (refreshed.ok) {
        pendingCookies.length = 0;
        pendingCookies.push(...buildSessionCookieSpecs(refreshed.data.session, secure));
        upstreamRes = await callUpstream(refreshed.data.session.access_token);
      } else if (refreshed.error.code === 'AUTH_INVALID_CREDENTIALS') {
        pendingCookies.length = 0;
        pendingCookies.push(...buildClearSessionCookieSpecs(secure));
      }
    } else if (
      matched.surface === 'private' &&
      upstreamRes.status === 401 &&
      !refreshToken
    ) {
      pendingCookies.length = 0;
      pendingCookies.push(...buildClearSessionCookieSpecs(secure));
    }

    const upstreamReqId = upstreamRes.headers.get('x-request-id') || requestId;
    const retryAfter = upstreamRes.headers.get('retry-after');
    const upstreamCacheControl = upstreamRes.headers.get('cache-control');
    const mustNoStore =
      matched.surface === 'private' ||
      matched.isCheckoutConfirm ||
      matched.key === 'GET /videos/{id}/playback';

    const outHeaders: Record<string, string> = {
      'X-Request-Id': upstreamReqId,
      'Cache-Control': mustNoStore ? 'no-store' : upstreamCacheControl || 'no-store',
    };
    if (retryAfter) {
      outHeaders['Retry-After'] = retryAfter;
    }

    if (upstreamRes.status === 204) {
      return {
        status: 204,
        headers: outHeaders,
        bodyText: null,
        setCookies: pendingCookies,
      };
    }

    const rawText = await upstreamRes.text();
    let parsedJson: unknown = null;
    if (rawText) {
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        parsedJson = null;
      }
    }

    // Thành công (200 / 201 / 202) có vỏ chuẩn { data }
    if (
      upstreamRes.ok &&
      parsedJson &&
      typeof parsedJson === 'object' &&
      'data' in parsedJson
    ) {
      outHeaders['Content-Type'] = 'application/json; charset=utf-8';
      return {
        status: upstreamRes.status,
        headers: outHeaders,
        bodyText: rawText,
        setCookies: pendingCookies,
      };
    }

    // Chuẩn hóa lỗi từ Edge hoặc Kong Relay (khi không có vỏ JSON chuẩn)
    const normalizedErr = normalizeRelayError(
      upstreamRes.ok ? 502 : upstreamRes.status,
      parsedJson,
      upstreamReqId,
      { isCheckoutConfirm: matched.isCheckoutConfirm }
    );
    const errStatus = upstreamRes.ok ? 503 : upstreamRes.status;
    return jsonErrorOutcome(
      errStatus,
      normalizedErr.code,
      normalizedErr.message,
      normalizedErr.request_id,
      pendingCookies,
      retryAfter
    );
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    const normalizedErr = normalizeRelayError(503, null, requestId, {
      isCheckoutConfirm: matched.isCheckoutConfirm,
      isTimeout,
    });
    return jsonErrorOutcome(
      503,
      normalizedErr.code,
      isTimeout && !matched.isCheckoutConfirm
        ? 'Yêu cầu tới máy chủ quá hạn chờ (14 giây). Vui lòng thử lại.'
        : normalizedErr.message,
      requestId,
      pendingCookies
    );
  }
}
