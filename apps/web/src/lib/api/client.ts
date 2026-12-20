// ============================================================
// SMARTSHOP AI WEB — TYPED CLIENT FOR /api/v1 & /api/auth
// Tự động gắn X-CSRF-Token từ cookie ss_csrf_token, timeout 16s
// ============================================================

import type { ApiErrorBody, Profile } from '../types';
import { describeApiError } from './routing';

export const WEB_CLIENT_TIMEOUT_MS = 16_000;
const CSRF_COOKIE_NAME = 'ss_csrf_token';

export type WebApiResult<T> =
  | { ok: true; status: number; data: T; requestId: string | null }
  | { ok: false; status: number; error: ApiErrorBody; retryAfterSec: number | null };

export interface WebRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

function readBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

let inflightCsrfFetch: Promise<string | null> | null = null;

export async function ensureBrowserCsrfToken(
  fetchFn: typeof fetch = fetch
): Promise<string | null> {
  const existing = readBrowserCookie(CSRF_COOKIE_NAME);
  if (existing && existing.length >= 32) return existing;

  if (!inflightCsrfFetch) {
    inflightCsrfFetch = fetchFn('/api/auth/csrf', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as
          | { data?: { csrf_token?: string } }
          | null;
        return json?.data?.csrf_token ?? readBrowserCookie(CSRF_COOKIE_NAME);
      })
      .catch(() => null)
      .finally(() => {
        inflightCsrfFetch = null;
      });
  }
  return inflightCsrfFetch;
}

export async function webFetchJson<T>(
  url: string,
  options: WebRequestOptions = {},
  fetchFn: typeof fetch = fetch
): Promise<WebApiResult<T>> {
  const method = options.method ?? 'GET';
  const isStateChanging =
    method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (isStateChanging) {
    const csrfToken = await ensureBrowserCsrfToken(fetchFn);
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEB_CLIENT_TIMEOUT_MS);
  options.signal?.addEventListener('abort', () => controller.abort());

  try {
    const res = await fetchFn(url, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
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

    const fallbackCode =
      res.status === 401
        ? 'UNAUTHENTICATED'
        : res.status === 403
        ? 'FORBIDDEN'
        : res.status === 429
        ? 'RATE_LIMITED'
        : res.status >= 500
        ? 'SERVICE_UNAVAILABLE'
        : 'INTERNAL_ERROR';

    const errBody: ApiErrorBody = json?.error ?? {
      code: fallbackCode,
      message: describeApiError({ code: fallbackCode }),
      request_id: requestId ?? 'client-unknown',
    };

    return {
      ok: false,
      status: res.status,
      error: errBody,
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
          ? 'Yêu cầu quá thời gian chờ (16 giây). Vui lòng thử lại.'
          : 'Không có kết nối mạng hoặc không thể liên lạc máy chủ. Vui lòng thử lại.',
        request_id: 'client-network',
      },
      retryAfterSec: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

export const webApi = {
  request: <T>(path: string, options?: WebRequestOptions) =>
    webFetchJson<T>(`/api/v1${path.startsWith('/') ? path : `/${path}`}`, options),
  getMe: () => webFetchJson<Profile>('/api/v1/me'),
  patchMe: (displayName: string) =>
    webFetchJson<Profile>('/api/v1/me', {
      method: 'PATCH',
      body: { display_name: displayName },
    }),
};

export interface WebSessionResponse {
  authenticated: boolean;
  profile: Profile | null;
  csrf_token: string;
  session_expired?: boolean;
}

export const webAuthApi = {
  getSession: () => webFetchJson<WebSessionResponse>('/api/auth/session'),
  login: (email: string, password: string) =>
    webFetchJson<{ profile: Profile; csrf_token: string }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  register: (payload: { display_name: string; email: string; password: string }) =>
    webFetchJson<{
      requires_email_confirmation: boolean;
      profile: Profile | null;
      csrf_token?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: payload,
    }),
  logout: () =>
    webFetchJson<{
      signed_out: boolean;
      revocation_confirmed: boolean;
      code?: string;
      csrf_token: string;
    }>('/api/auth/logout', { method: 'POST' }),
  refresh: () =>
    webFetchJson<{ refreshed: boolean; profile: Profile }>('/api/auth/refresh', {
      method: 'POST',
    }),
  forgotPassword: (email: string) =>
    webFetchJson<{ accepted: boolean }>('/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    }),
  establishRecoverySession: (payload: {
    token_hash?: string;
    token?: string;
    code?: string;
    access_token?: string;
    refresh_token?: string;
    type?: string;
  }) =>
    webFetchJson<{ recovery_ready: boolean }>('/api/auth/recovery-session', {
      method: 'POST',
      body: payload,
    }),
  resetPassword: (password: string) =>
    webFetchJson<{ updated: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: { password },
    }),
};

export { describeApiError };
