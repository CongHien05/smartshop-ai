// ============================================================
// SMARTSHOP AI WEB — SECURE COOKIE, ORIGIN & CSRF PROTECTION
// Theo SYSTEM-ARCHITECTURE-v1.0.md §6.2 & API-DESIGN-v1.0.md §2.1, §3
// ============================================================

import { randomBytes, timingSafeEqual } from 'node:crypto';

export const ACCESS_TOKEN_COOKIE = 'ss_access_token';
export const REFRESH_TOKEN_COOKIE = 'ss_refresh_token';
export const RECOVERY_TOKEN_COOKIE = 'ss_recovery_session';
export const CSRF_TOKEN_COOKIE = 'ss_csrf_token';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const REFRESH_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days
const RECOVERY_MAX_AGE_SEC = 60 * 15; // 15 minutes
const CSRF_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

export interface CookieSerializeOptions {
  name: string;
  value: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax' | 'strict';
  path: string;
  maxAge: number;
}

export function isSecureRequest(
  requestUrl: string,
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
  if (nodeEnv === 'production') return true;
  try {
    return new URL(requestUrl).protocol === 'https:';
  } catch {
    return false;
  }
}

export function generateCsrfToken(): string {
  return randomBytes(32).toString('hex');
}

export function verifyCsrfDoubleSubmit(
  cookieToken: string | undefined | null,
  headerToken: string | undefined | null
): boolean {
  if (!cookieToken || !headerToken) return false;
  const a = Buffer.from(cookieToken.trim(), 'utf8');
  const b = Buffer.from(headerToken.trim(), 'utf8');
  if (a.length < 32 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function parseAllowedWebOrigins(
  requestUrl: string,
  allowedOriginsEnv?: string
): Set<string> {
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(requestUrl).origin);
  } catch {
    // ignore malformed requestUrl
  }
  if (allowedOriginsEnv) {
    for (const part of allowedOriginsEnv.split(',')) {
      const trimmed = part.trim();
      if (!trimmed || trimmed === '*') continue;
      try {
        const u = new URL(trimmed);
        if (u.origin === trimmed && (u.protocol === 'http:' || u.protocol === 'https:')) {
          allowed.add(u.origin);
        }
      } catch {
        // ignore invalid origin entries
      }
    }
  }
  return allowed;
}

/**
 * Kiểm tra Origin / Sec-Fetch-Site cho thao tác ghi (POST/PUT/PATCH/DELETE)
 * và chặn Origin lạ trên cả GET nếu trình duyệt gửi header Origin.
 */
export function verifySameOriginRequest(params: {
  method: string;
  requestUrl: string;
  headers: Headers;
  allowedOriginsEnv?: string;
}): boolean {
  const method = params.method.toUpperCase();
  const isStateChanging =
    method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

  const secFetchSite = params.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const allowed = parseAllowedWebOrigins(params.requestUrl, params.allowedOriginsEnv);
  const origin = params.headers.get('origin');

  if (origin !== null) {
    return allowed.has(origin);
  }

  if (!isStateChanging) {
    return true;
  }

  // Fallback for state-changing requests when Origin is omitted by older user-agents: check Referer
  const referer = params.headers.get('referer');
  if (referer) {
    try {
      return allowed.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  // Require Origin or same-origin Sec-Fetch-Site on state-changing requests
  return secFetchSite === 'same-origin';
}

/** Giải mã payload JWT (chỉ để kiểm tra hạn `exp` phía proxy trước khi quyết định refresh). */
export function decodeJwtExp(token: string | undefined | null): number | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(json) as { exp?: unknown };
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp : null;
  } catch {
    return null;
  }
}

export function isJwtExpiringSoon(
  token: string | undefined | null,
  skewSeconds = 30,
  nowMs = Date.now()
): boolean {
  if (!token) return true;
  const exp = decodeJwtExp(token);
  if (exp === null) return true;
  return exp <= Math.floor(nowMs / 1000) + skewSeconds;
}

export function buildSessionCookieSpecs(
  session: { access_token: string; refresh_token: string; expires_in?: number },
  secure: boolean
): CookieSerializeOptions[] {
  const accessMaxAge =
    typeof session.expires_in === 'number' && session.expires_in > 0
      ? Math.min(Math.floor(session.expires_in), REFRESH_MAX_AGE_SEC)
      : 3600;
  return [
    {
      name: ACCESS_TOKEN_COOKIE,
      value: session.access_token,
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: accessMaxAge,
    },
    {
      name: REFRESH_TOKEN_COOKIE,
      value: session.refresh_token,
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: REFRESH_MAX_AGE_SEC,
    },
  ];
}

export function buildClearSessionCookieSpecs(secure: boolean): CookieSerializeOptions[] {
  return [
    {
      name: ACCESS_TOKEN_COOKIE,
      value: '',
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    },
    {
      name: REFRESH_TOKEN_COOKIE,
      value: '',
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    },
    {
      name: RECOVERY_TOKEN_COOKIE,
      value: '',
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/api/auth',
      maxAge: 0,
    },
  ];
}

export function buildRecoveryCookieSpec(
  payload: { access_token: string; refresh_token: string },
  secure: boolean
): CookieSerializeOptions {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return {
    name: RECOVERY_TOKEN_COOKIE,
    value: encoded,
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: RECOVERY_MAX_AGE_SEC,
  };
}

export function parseRecoveryCookieValue(
  raw: string | undefined | null
): { access_token: string; refresh_token: string } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
      access_token?: unknown;
      refresh_token?: unknown;
    };
    if (
      typeof parsed.access_token === 'string' &&
      parsed.access_token.length > 0 &&
      typeof parsed.refresh_token === 'string' &&
      parsed.refresh_token.length > 0
    ) {
      return { access_token: parsed.access_token, refresh_token: parsed.refresh_token };
    }
    return null;
  } catch {
    return null;
  }
}

export function buildCsrfCookieSpec(token: string, secure: boolean): CookieSerializeOptions {
  return {
    name: CSRF_TOKEN_COOKIE,
    value: token,
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: CSRF_MAX_AGE_SEC,
  };
}

/** Chỉ cho phép đường dẫn điều hướng nội bộ an toàn (chống Open Redirect). */
export function sanitizeInternalNextPath(nextParam: string | undefined | null, fallback = '/'): string {
  if (!nextParam || typeof nextParam !== 'string') return fallback;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}
