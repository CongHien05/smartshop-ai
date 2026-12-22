// ============================================================
// PURE FETCH ENGINE FOR SMARTSHOP AI MOBILE API (T003)
// Không phụ thuộc trực tiếp vào react-native nên test được 100%
// bằng Node test runner với mock fetch + mock token provider.
// ============================================================

import {
  buildEdgeUrl,
  isPublicRoute,
  normalizeMobileRelayError,
  type ApiErrorBody,
} from './routing';

export const REQUEST_TIMEOUT_MS = 16000;

export type ApiResult<T> =
  | {
      ok: true;
      status: number;
      data: T;
      requestId: string | null;
      retryAfterSec?: number | null;
    }
  | { ok: false; status: number; error: ApiErrorBody; retryAfterSec: number | null };

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface HttpClientDeps {
  getBaseUrl: () => string | undefined;
  getAnonKey: () => string | undefined;
  getAccessToken: () => Promise<string | null>;
  refreshAccessToken?: () => Promise<string | null>;
  onSessionInvalidated?: () => void | Promise<void>;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export function createHttpClient(deps: HttpClientDeps) {
  const fetchFn = deps.fetchFn ?? fetch;
  const timeoutMs = deps.timeoutMs ?? REQUEST_TIMEOUT_MS;

  return async function request<T>(
    path: string,
    options: ApiRequestOptions = {}
  ): Promise<ApiResult<T>> {
    const baseUrl = deps.getBaseUrl()?.trim();
    const anonKey = deps.getAnonKey()?.trim();
    if (!baseUrl || !anonKey || anonKey.startsWith('PLACEHOLDER_')) {
      return {
        ok: false,
        status: 0,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message:
            'Chưa cấu hình kết nối Backend (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
        },
        retryAfterSec: null,
      };
    }

    const method = (options.method ?? 'GET').toUpperCase() as NonNullable<
      ApiRequestOptions['method']
    >;
    const cleanPathname = (path.startsWith('/') ? path : `/${path}`).split('?')[0];
    const isCheckoutConfirm = method === 'POST' && cleanPathname === '/checkout';
    const isPub = isPublicRoute(method, path);

    let bearerToken: string | null = null;
    if (!isPub) {
      bearerToken = await deps.getAccessToken();
      if (!bearerToken && deps.refreshAccessToken) {
        bearerToken = await deps.refreshAccessToken();
      }
      if (!bearerToken) {
        return {
          ok: false,
          status: 401,
          error: { code: 'UNAUTHENTICATED', message: 'Vui lòng đăng nhập để tiếp tục.' },
          retryAfterSec: null,
        };
      }
    }

    const serializedBody = options.body !== undefined ? JSON.stringify(options.body) : undefined;

    const executeFetch = async (token: string | null): Promise<Response> => {
      const headers: Record<string, string> = {
        apikey: anonKey,
        Accept: 'application/json',
      };
      if (!isPub && token) {
        headers.Authorization = `Bearer ${token}`;
      }
      if (serializedBody !== undefined) headers['Content-Type'] = 'application/json';
      if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const abort = () => controller.abort();
      if (options.signal?.aborted) abort();
      else options.signal?.addEventListener('abort', abort, { once: true });

      try {
        return await fetchFn(buildEdgeUrl(baseUrl, method, path), {
          method,
          headers,
          body: serializedBody,
          redirect: 'error',
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', abort);
      }
    };

    try {
      let res = await executeFetch(bearerToken);
      let invalidationNotified = false;
      const notifyInvalidated = async () => {
        if (invalidationNotified) return;
        invalidationNotified = true;
        await deps.onSessionInvalidated?.();
      };

      // Thử refresh token đúng 1 lần khi nhận 401 (không tự gửi lại POST /checkout theo API §2.1 & §7)
      if (!isPub && res.status === 401 && !isCheckoutConfirm && deps.refreshAccessToken) {
        const refreshedToken = await deps.refreshAccessToken();
        if (refreshedToken) {
          res = await executeFetch(refreshedToken);
        } else {
          await notifyInvalidated();
        }
      } else if (!isPub && res.status === 401 && !deps.refreshAccessToken) {
        await notifyInvalidated();
      }

      const requestId = res.headers.get('X-Request-Id');
      const retryAfterSec = Number(res.headers.get('Retry-After')) || null;

      if (res.status === 204) {
        return { ok: true, status: 204, data: null as T, requestId };
      }

      const json = (await res.json().catch(() => null)) as
        | { data?: T; error?: ApiErrorBody }
        | null;

      if (res.ok && json && typeof json === 'object' && 'data' in json) {
        return {
          ok: true,
          status: res.status,
          data: json.data as T,
          requestId,
          ...(retryAfterSec !== null ? { retryAfterSec } : {}),
        };
      }

      // Nếu sau khi retry vẫn 401 thì thông báo vô hiệu hóa phiên cục bộ
      if (!isPub && res.status === 401) {
        await notifyInvalidated();
      }

      const normalizedError = normalizeMobileRelayError(
        res.ok ? 502 : res.status,
        json,
        requestId,
        { isCheckoutConfirm }
      );

      return {
        ok: false,
        status: res.ok ? 503 : res.status,
        error: normalizedError,
        retryAfterSec,
      };
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      if (isCheckoutConfirm && aborted) {
        return {
          ok: false,
          status: 0,
          error: normalizeMobileRelayError(503, null, null, {
            isCheckoutConfirm: true,
            isTimeout: true,
          }),
          retryAfterSec: null,
        };
      }
      return {
        ok: false,
        status: 0,
        error: {
          code: aborted ? 'TIMEOUT' : 'NETWORK_UNAVAILABLE',
          message: aborted
            ? 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.'
            : 'Không có kết nối mạng. Vui lòng kiểm tra và thử lại.',
        },
        retryAfterSec: null,
      };
    }
  };
}
