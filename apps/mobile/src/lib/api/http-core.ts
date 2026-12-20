// ============================================================
// PURE FETCH ENGINE FOR SMARTSHOP AI MOBILE API
// - Supports Retry-After on BOTH ok (202 Processing) and error (429/503) responses
// - Cleans up AbortSignal listeners and separates caller cancel from timeout
// - Guards against malformed JSON responses cleanly
// ============================================================

import { buildEdgeUrl, isPublicRoute, type ApiErrorBody } from './routing';

export const REQUEST_TIMEOUT_MS = 15000;

export type ApiResult<T> =
  | {
      ok: true;
      status: number;
      data: T;
      requestId: string | null;
      retryAfterSec: number | null;
    }
  | {
      ok: false;
      status: number;
      error: ApiErrorBody;
      retryAfterSec: number | null;
    };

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

function parseRetryAfterSeconds(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (Number.isFinite(num) && num >= 0) return Math.ceil(num);
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, Math.ceil((dateMs - Date.now()) / 1000));
  }
  return null;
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

    if (options.signal?.aborted) {
      return {
        ok: false,
        status: 0,
        error: {
          code: 'REQUEST_CANCELLED',
          message: 'Yêu cầu đã được hủy trước khi gửi.',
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
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onCallerAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onCallerAbort, { once: true });

    try {
      const res = await fetchFn(buildEdgeUrl(baseUrl, method, path), {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const requestId = res.headers.get('X-Request-Id');
      const retryAfterSec = parseRetryAfterSeconds(res.headers.get('Retry-After'));

      if (res.status === 204) {
        return { ok: true, status: 204, data: null as T, requestId, retryAfterSec };
      }

      const json = (await res.json().catch(() => null)) as
        | { data?: T; error?: ApiErrorBody }
        | null;

      if (res.ok) {
        if (json && typeof json === 'object' && 'data' in json) {
          return { ok: true, status: res.status, data: json.data as T, requestId, retryAfterSec };
        }
        return {
          ok: false,
          status: res.status,
          error: {
            code: 'INVALID_RESPONSE',
            message: 'Phản hồi từ máy chủ sai định dạng dữ liệu.',
            request_id: requestId ?? undefined,
          },
          retryAfterSec,
        };
      }

      return {
        ok: false,
        status: res.status,
        error: json?.error ?? {
          code: res.status === 503 ? 'CHECKOUT_OUTCOME_UNKNOWN' : 'INTERNAL_ERROR',
          message: 'Phản hồi từ máy chủ không hợp lệ.',
          request_id: requestId ?? undefined,
        },
        retryAfterSec,
      };
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (isAbort && !timedOut && options.signal?.aborted) {
        return {
          ok: false,
          status: 0,
          error: {
            code: 'REQUEST_CANCELLED',
            message: 'Đã dừng chờ phản hồi trên thiết bị.',
          },
          retryAfterSec: null,
        };
      }
      return {
        ok: false,
        status: 0,
        error: {
          code: isAbort ? 'TIMEOUT' : 'NETWORK_UNAVAILABLE',
          message: isAbort
            ? 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.'
            : 'Không có kết nối mạng. Vui lòng kiểm tra và thử lại.',
        },
        retryAfterSec: null,
      };
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onCallerAbort);
    }
  };
}
