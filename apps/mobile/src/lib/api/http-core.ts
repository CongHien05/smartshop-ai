// ============================================================
// PURE FETCH ENGINE FOR SMARTSHOP AI MOBILE API
// Không phụ thuộc trực tiếp vào react-native nên test được 100%
// bằng Node test runner với mock fetch + mock token provider.
// ============================================================

import { buildEdgeUrl, isPublicRoute, type ApiErrorBody } from './routing';

export const REQUEST_TIMEOUT_MS = 15000;

export type ApiResult<T> =
  | { ok: true; status: number; data: T; requestId: string | null }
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
    const baseUrl = deps.getBaseUrl();
    const anonKey = deps.getAnonKey();
    if (!baseUrl || !anonKey) {
      return {
        ok: false,
        status: 0,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'Chưa cấu hình Backend. Ứng dụng đang chạy ở chế độ Demo.',
        },
        retryAfterSec: null,
      };
    }

    const method = options.method ?? 'GET';
    const headers: Record<string, string> = {
      apikey: anonKey,
      Accept: 'application/json',
    };

    if (!isPublicRoute(method, path)) {
      const token = await deps.getAccessToken();
      if (!token) {
        return {
          ok: false,
          status: 401,
          error: { code: 'UNAUTHENTICATED', message: 'Vui lòng đăng nhập để tiếp tục.' },
          retryAfterSec: null,
        };
      }
      headers.Authorization = `Bearer ${token}`;
    }

    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    options.signal?.addEventListener('abort', () => controller.abort());

    try {
      const res = await fetchFn(buildEdgeUrl(baseUrl, method, path), {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const requestId = res.headers.get('X-Request-Id');
      if (res.status === 204) {
        return { ok: true, status: 204, data: null as T, requestId };
      }

      const json = (await res.json().catch(() => null)) as
        | { data?: T; error?: ApiErrorBody }
        | null;

      if (res.ok && json && 'data' in json) {
        return { ok: true, status: res.status, data: json.data as T, requestId };
      }

      return {
        ok: false,
        status: res.status,
        error: json?.error ?? {
          code: 'INTERNAL_ERROR',
          message: 'Phản hồi từ máy chủ không hợp lệ.',
          request_id: requestId ?? undefined,
        },
        retryAfterSec: Number(res.headers.get('Retry-After')) || null,
      };
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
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
    } finally {
      clearTimeout(timer);
    }
  };
}
