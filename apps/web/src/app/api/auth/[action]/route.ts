// ============================================================
// SMARTSHOP AI WEB — AUTH BFF ROUTE HANDLERS (T022)
// Quản lý phiên cookie HttpOnly, CSRF Double-Submit, Refresh & GET /me
// ============================================================

import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import type { Profile } from '@/lib/types';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_HEADER_NAME,
  CSRF_TOKEN_COOKIE,
  RECOVERY_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  buildClearSessionCookieSpecs,
  buildCsrfCookieSpec,
  buildRecoveryCookieSpec,
  buildSessionCookieSpecs,
  generateCsrfToken,
  isJwtExpiringSoon,
  isSecureRequest,
  parseRecoveryCookieValue,
  verifyCsrfDoubleSubmit,
  verifySameOriginRequest,
  type CookieSerializeOptions,
} from '@/lib/auth/cookie-config';
import {
  establishRecoverySession,
  readWebSupabaseConfig,
  refreshServerSession,
  requestPasswordRecovery,
  resetPasswordWithRecoveryToken,
  revokeServerSession,
  signInWithEmailPassword,
  signUpWithEmailPassword,
} from '@/lib/auth/supabase-server';
import { buildUpstreamEdgeUrl, normalizeRelayError } from '@/lib/api/routing';
import { PROXY_UPSTREAM_TIMEOUT_MS } from '@/lib/api/bff-proxy';

type AuthRouteCtx = { params: Promise<{ action: string }> };

function applyCookies(response: NextResponse, specs: readonly CookieSerializeOptions[]) {
  for (const ck of specs) {
    response.cookies.set(ck.name, ck.value, {
      httpOnly: ck.httpOnly,
      secure: ck.secure,
      sameSite: ck.sameSite,
      path: ck.path,
      maxAge: ck.maxAge,
    });
  }
  return response;
}

function jsonSuccess<T>(
  data: T,
  status: number,
  requestId: string,
  cookies: readonly CookieSerializeOptions[] = []
) {
  const res = NextResponse.json(
    { data },
    {
      status,
      headers: {
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
      },
    }
  );
  return applyCookies(res, cookies);
}

function jsonError(
  status: number,
  code: string,
  message: string,
  requestId: string,
  cookies: readonly CookieSerializeOptions[] = [],
  retryAfterSec?: number | null
) {
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    'X-Request-Id': requestId,
  };
  if (retryAfterSec && retryAfterSec > 0) {
    headers['Retry-After'] = String(retryAfterSec);
  }
  const res = NextResponse.json(
    {
      error: {
        code,
        message,
        request_id: requestId,
      },
    },
    { status, headers }
  );
  return applyCookies(res, cookies);
}

async function fetchEdgeProfile(
  accessToken: string,
  method: 'GET' | 'PATCH' = 'GET',
  displayName?: string
): Promise<
  | { ok: true; profile: Profile; requestId: string }
  | { ok: false; status: number; code: string; message: string; requestId: string }
> {
  const requestId = randomUUID();
  const config = readWebSupabaseConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'API backend chưa được cấu hình hợp lệ.',
      requestId,
    };
  }

  const url = buildUpstreamEdgeUrl(config.supabaseOrigin, 'private', '/me', '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROXY_UPSTREAM_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method,
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        ...(method === 'PATCH' ? { 'Content-Type': 'application/json' } : {}),
      },
      body: method === 'PATCH' ? JSON.stringify({ display_name: displayName }) : undefined,
      redirect: 'error',
      cache: 'no-store',
      signal: controller.signal,
    });

    const upstreamReqId = res.headers.get('x-request-id') || requestId;
    const raw = await res.json().catch(() => null);
    if (res.ok && raw && typeof raw === 'object' && 'data' in raw && raw.data) {
      return { ok: true, profile: raw.data as Profile, requestId: upstreamReqId };
    }

    const normalized = normalizeRelayError(res.ok ? 502 : res.status, raw, upstreamReqId);
    return {
      ok: false,
      status: res.ok ? 503 : res.status,
      code: normalized.code,
      message: normalized.message,
      requestId: normalized.request_id,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: isTimeout
        ? 'Quá thời gian chờ phản hồi từ máy chủ hồ sơ (/me).'
        : 'Không thể kết nối tới máy chủ hồ sơ (/me). Vui lòng thử lại.',
      requestId,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: NextRequest, ctx: AuthRouteCtx) {
  const { action } = await ctx.params;
  const requestId = randomUUID();
  const secure = isSecureRequest(request.url);

  if (
    !verifySameOriginRequest({
      method: 'GET',
      requestUrl: request.url,
      headers: request.headers,
      allowedOriginsEnv: process.env.SMARTSHOP_ALLOWED_ORIGINS,
    })
  ) {
    return jsonError(403, 'FORBIDDEN', 'Origin không được phép.', requestId);
  }

  const pendingCookies: CookieSerializeOptions[] = [];
  let csrfToken = request.cookies.get(CSRF_TOKEN_COOKIE)?.value;
  if (!csrfToken || csrfToken.length < 32) {
    csrfToken = generateCsrfToken();
    pendingCookies.push(buildCsrfCookieSpec(csrfToken, secure));
  }

  if (action === 'csrf') {
    return jsonSuccess({ csrf_token: csrfToken }, 200, requestId, pendingCookies);
  }

  if (action === 'session') {
    let accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
    const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

    if (!accessToken && !refreshToken) {
      return jsonSuccess(
        { authenticated: false, profile: null, csrf_token: csrfToken },
        200,
        requestId,
        pendingCookies
      );
    }

    let didRefresh = false;
    if ((!accessToken || isJwtExpiringSoon(accessToken, 30)) && refreshToken) {
      const refreshed = await refreshServerSession(refreshToken);
      didRefresh = true;
      if (refreshed.ok) {
        accessToken = refreshed.data.session.access_token;
        pendingCookies.push(...buildSessionCookieSpecs(refreshed.data.session, secure));
      } else if (refreshed.error.code === 'AUTH_INVALID_CREDENTIALS') {
        pendingCookies.push(...buildClearSessionCookieSpecs(secure));
        return jsonSuccess(
          { authenticated: false, profile: null, csrf_token: csrfToken, session_expired: true },
          200,
          requestId,
          pendingCookies
        );
      } else {
        return jsonError(
          refreshed.error.status,
          refreshed.error.code,
          refreshed.error.message,
          requestId,
          pendingCookies
        );
      }
    }

    if (!accessToken) {
      pendingCookies.push(...buildClearSessionCookieSpecs(secure));
      return jsonSuccess(
        { authenticated: false, profile: null, csrf_token: csrfToken },
        200,
        requestId,
        pendingCookies
      );
    }

    let meRes = await fetchEdgeProfile(accessToken, 'GET');
    if (!meRes.ok && meRes.status === 401 && !didRefresh && refreshToken) {
      const refreshed = await refreshServerSession(refreshToken);
      if (refreshed.ok) {
        accessToken = refreshed.data.session.access_token;
        pendingCookies.push(...buildSessionCookieSpecs(refreshed.data.session, secure));
        meRes = await fetchEdgeProfile(accessToken, 'GET');
      } else if (refreshed.error.code === 'AUTH_INVALID_CREDENTIALS') {
        pendingCookies.push(...buildClearSessionCookieSpecs(secure));
        return jsonSuccess(
          { authenticated: false, profile: null, csrf_token: csrfToken, session_expired: true },
          200,
          requestId,
          pendingCookies
        );
      }
    }

    if (!meRes.ok) {
      if (meRes.status === 401) {
        pendingCookies.push(...buildClearSessionCookieSpecs(secure));
        return jsonSuccess(
          { authenticated: false, profile: null, csrf_token: csrfToken, session_expired: true },
          200,
          meRes.requestId,
          pendingCookies
        );
      }
      return jsonError(meRes.status, meRes.code, meRes.message, meRes.requestId, pendingCookies);
    }

    return jsonSuccess(
      { authenticated: true, profile: meRes.profile, csrf_token: csrfToken },
      200,
      meRes.requestId,
      pendingCookies
    );
  }

  return jsonError(404, 'NOT_FOUND', 'Không tìm thấy endpoint xác thực.', requestId);
}

export async function POST(request: NextRequest, ctx: AuthRouteCtx) {
  const { action } = await ctx.params;
  const requestId = randomUUID();
  const secure = isSecureRequest(request.url);

  if (
    !verifySameOriginRequest({
      method: 'POST',
      requestUrl: request.url,
      headers: request.headers,
      allowedOriginsEnv: process.env.SMARTSHOP_ALLOWED_ORIGINS,
    })
  ) {
    return jsonError(403, 'FORBIDDEN', 'Nguồn gốc yêu cầu (Origin) không hợp lệ.', requestId);
  }

  const csrfCookie = request.cookies.get(CSRF_TOKEN_COOKIE)?.value;
  const csrfHeader = request.headers.get(CSRF_HEADER_NAME);
  if (!verifyCsrfDoubleSubmit(csrfCookie, csrfHeader)) {
    return jsonError(
      403,
      'FORBIDDEN',
      'Thiếu hoặc sai mã bảo vệ CSRF. Vui lòng tải lại trang và thử lại.',
      requestId
    );
  }

  let body: Record<string, unknown> = {};
  const rawBody = await request.text();
  if (rawBody.trim()) {
    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return jsonError(400, 'VALIDATION_ERROR', 'Cấu trúc JSON không hợp lệ.', requestId);
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return jsonError(400, 'VALIDATION_ERROR', 'Cấu trúc JSON không hợp lệ.', requestId);
    }
  }

  if (action === 'login') {
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const authRes = await signInWithEmailPassword({ email, password });
    if (!authRes.ok) {
      return jsonError(
        authRes.error.status,
        authRes.error.code,
        authRes.error.message,
        requestId,
        [],
        authRes.error.retryAfterSec
      );
    }

    const rotatedCsrf = generateCsrfToken();
    const cookiesToSet: CookieSerializeOptions[] = [
      ...buildSessionCookieSpecs(authRes.data.session, secure),
      buildCsrfCookieSpec(rotatedCsrf, secure),
    ];

    // Theo Sequence Diagram 10.1: ngay sau signInWithPassword phải đọc GET /me để lấy vai trò nghiệp vụ chuẩn
    const meRes = await fetchEdgeProfile(authRes.data.session.access_token, 'GET');
    if (!meRes.ok) {
      if (meRes.status === 401) {
        return jsonError(
          401,
          'UNAUTHENTICATED',
          meRes.message,
          meRes.requestId,
          buildClearSessionCookieSpecs(secure)
        );
      }
      // Lưu cookie phiên Auth nhưng báo rõ lỗi đọc hồ sơ quyền /me để người dùng thử tải lại
      return jsonError(meRes.status, meRes.code, meRes.message, meRes.requestId, cookiesToSet);
    }

    return jsonSuccess(
      { profile: meRes.profile, csrf_token: rotatedCsrf },
      200,
      meRes.requestId,
      cookiesToSet
    );
  }

  if (action === 'register') {
    const displayName = typeof body.display_name === 'string' ? body.display_name : '';
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    let originUrl: string | undefined;
    try {
      originUrl = `${new URL(request.url).origin}/dang-nhap`;
    } catch {
      originUrl = undefined;
    }

    const regRes = await signUpWithEmailPassword({
      email,
      password,
      displayName,
      emailRedirectTo: originUrl,
    });

    if (!regRes.ok) {
      return jsonError(regRes.error.status, regRes.error.code, regRes.error.message, requestId);
    }

    if (!regRes.data.session) {
      return jsonSuccess(
        { requires_email_confirmation: true, profile: null },
        200,
        requestId
      );
    }

    const rotatedCsrf = generateCsrfToken();
    const cookiesToSet: CookieSerializeOptions[] = [
      ...buildSessionCookieSpecs(regRes.data.session, secure),
      buildCsrfCookieSpec(rotatedCsrf, secure),
    ];

    // Khởi tạo hồ sơ idempotent qua GET /me rồi lưu display_name qua PATCH /me
    const initMe = await fetchEdgeProfile(regRes.data.session.access_token, 'GET');
    let finalProfile: Profile | null = initMe.ok ? initMe.profile : null;
    if (initMe.ok && initMe.profile.display_name === null && displayName.trim()) {
      const patched = await fetchEdgeProfile(
        regRes.data.session.access_token,
        'PATCH',
        displayName.trim()
      );
      if (patched.ok) {
        finalProfile = patched.profile;
      } else {
        return jsonError(patched.status, patched.code, patched.message, patched.requestId, cookiesToSet);
      }
    }

    if (!finalProfile) {
      return jsonError(
        initMe.ok ? 503 : initMe.status,
        initMe.ok ? 'SERVICE_UNAVAILABLE' : initMe.code,
        initMe.ok
          ? 'Tài khoản đã tạo nhưng chưa đồng bộ được hồ sơ /me.'
          : initMe.message,
        requestId,
        cookiesToSet
      );
    }

    return jsonSuccess(
      {
        requires_email_confirmation: false,
        profile: finalProfile,
        csrf_token: rotatedCsrf,
      },
      200,
      requestId,
      cookiesToSet
    );
  }

  if (action === 'logout') {
    const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
    const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
    const rotatedCsrf = generateCsrfToken();
    const clearCookies: CookieSerializeOptions[] = [
      ...buildClearSessionCookieSpecs(secure),
      buildCsrfCookieSpec(rotatedCsrf, secure),
    ];

    const { revocationConfirmed } = await revokeServerSession(accessToken, refreshToken);
    return jsonSuccess(
      {
        signed_out: true,
        revocation_confirmed: revocationConfirmed,
        ...(revocationConfirmed ? {} : { code: 'AUTH_REVOCATION_UNCONFIRMED' }),
        csrf_token: rotatedCsrf,
      },
      200,
      requestId,
      clearCookies
    );
  }

  if (action === 'refresh') {
    const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value ?? '';
    const refreshed = await refreshServerSession(refreshToken);
    if (!refreshed.ok) {
      const cookiesToClear =
        refreshed.error.code === 'AUTH_INVALID_CREDENTIALS'
          ? buildClearSessionCookieSpecs(secure)
          : [];
      return jsonError(
        refreshed.error.status,
        refreshed.error.code,
        refreshed.error.message,
        requestId,
        cookiesToClear
      );
    }

    const cookiesToSet = buildSessionCookieSpecs(refreshed.data.session, secure);
    const meRes = await fetchEdgeProfile(refreshed.data.session.access_token, 'GET');
    if (!meRes.ok) {
      return jsonError(meRes.status, meRes.code, meRes.message, meRes.requestId, cookiesToSet);
    }

    return jsonSuccess({ refreshed: true, profile: meRes.profile }, 200, meRes.requestId, cookiesToSet);
  }

  if (action === 'forgot-password') {
    const email = typeof body.email === 'string' ? body.email : '';
    const recRes = await requestPasswordRecovery({ email, requestUrl: request.url });
    if (!recRes.ok) {
      return jsonError(recRes.error.status, recRes.error.code, recRes.error.message, requestId);
    }
    return jsonSuccess({ accepted: true }, 200, requestId);
  }

  if (action === 'recovery-session') {
    const tokenHash =
      typeof body.token_hash === 'string'
        ? body.token_hash
        : typeof body.token === 'string'
        ? body.token
        : undefined;
    const code = typeof body.code === 'string' ? body.code : undefined;
    const accessToken = typeof body.access_token === 'string' ? body.access_token : undefined;
    const refreshToken = typeof body.refresh_token === 'string' ? body.refresh_token : undefined;
    const type = typeof body.type === 'string' ? body.type : undefined;

    const established = await establishRecoverySession({
      tokenHash,
      code,
      accessToken,
      refreshToken,
      type,
    });
    if (!established.ok) {
      return jsonError(
        established.error.status,
        established.error.code,
        established.error.message,
        requestId,
        [
          {
            name: RECOVERY_TOKEN_COOKIE,
            value: '',
            httpOnly: true,
            secure,
            sameSite: 'lax',
            path: '/api/auth',
            maxAge: 0,
          },
        ]
      );
    }

    const recoveryCookie = buildRecoveryCookieSpec(established.data, secure);
    return jsonSuccess({ recovery_ready: true }, 200, requestId, [recoveryCookie]);
  }

  if (action === 'reset-password') {
    const newPassword = typeof body.password === 'string' ? body.password : '';
    const recoveryRaw = request.cookies.get(RECOVERY_TOKEN_COOKIE)?.value;
    const recoverySession = parseRecoveryCookieValue(recoveryRaw);

    const resetRes = await resetPasswordWithRecoveryToken({
      recoverySession,
      newPassword,
    });

    const clearRecoveryCookie: CookieSerializeOptions = {
      name: RECOVERY_TOKEN_COOKIE,
      value: '',
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/api/auth',
      maxAge: 0,
    };

    if (!resetRes.ok) {
      const cookiesOnErr =
        resetRes.error.code === 'AUTH_RECOVERY_INVALID' ? [clearRecoveryCookie] : [];
      return jsonError(
        resetRes.error.status,
        resetRes.error.code,
        resetRes.error.message,
        requestId,
        cookiesOnErr
      );
    }

    return jsonSuccess({ updated: true }, 200, requestId, [clearRecoveryCookie]);
  }

  return jsonError(404, 'NOT_FOUND', 'Không tìm thấy thao tác xác thực yêu cầu.', requestId);
}
