// ============================================================
// SMARTSHOP AI MOBILE — PURE SUPABASE AUTH SDK & RBAC ENGINE (T023)
// Thuần TypeScript + @supabase/supabase-js@2.119.2 (không import react-native)
// để kiểm thử 100% bằng Node test runner (mock storage + mock fetch).
// ============================================================

import { createClient, type AuthError, type SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '../types';
import type { SafeSessionStorage } from '../api/secure-chunk-store';
import { describeApiError, type ApiErrorBody } from '../api/routing';
import type { ApiResult } from '../api/http-core';

export const SUPABASE_AUTH_STORAGE_KEY = 'smartshop_supabase_auth_v1';
export const LEGACY_DEMO_SESSION_KEY = 'smartshop_demo_session_v5';
export const LEGACY_ACCESS_TOKEN_KEY = 'smartshop_access_token';
export const MOBILE_AUTH_TIMEOUT_MS = 16_000;

export type MobileAccessLevel = 'U' | 'C' | 'S';

export function hasMobileRole(
  profile: Profile | null | undefined,
  access: MobileAccessLevel
): boolean {
  if (!profile || !Array.isArray(profile.roles)) return false;
  switch (access) {
    case 'U':
      return profile.roles.length > 0;
    case 'C':
      return profile.roles.includes('customer') || profile.roles.includes('seller');
    case 'S':
      return profile.roles.includes('seller');
    default:
      return false;
  }
}

export function describeMobileAccess(access: MobileAccessLevel): string {
  switch (access) {
    case 'U':
      return 'Tài khoản đã đăng nhập';
    case 'C':
      return 'Khách hàng (Customer / Seller)';
    case 'S':
      return 'Người bán đã được duyệt (Seller)';
  }
}

export interface RecoveryDeepLinkPayload {
  tokenHash?: string;
  code?: string;
  accessToken?: string;
  refreshToken?: string;
  type?: string;
  error?: string;
}

export const MOBILE_AUTH_EMAIL_PATH = {
  confirmation: 'auth/confirm-email',
  recovery: 'auth/reset-password',
} as const;

/** Match the route for this app and Metro host before reading any callback credentials. */
export function parseAuthEmailCallback(
  rawUrl: string | null,
  redirectUrl: string
): RecoveryDeepLinkPayload | null {
  if (!rawUrl || rawUrl.split(/[?#]/, 1)[0] !== redirectUrl.split(/[?#]/, 1)[0]) return null;
  return parseRecoveryDeepLink(rawUrl);
}

/** Phân tích URL deep link khôi phục mật khẩu (hỗ trợ cả query ?token_hash/?code và hash #access_token). */
export function parseRecoveryDeepLink(rawUrl: string | null | undefined): RecoveryDeepLinkPayload | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let queryStr = '';
  let hashStr = '';
  const hashIdx = trimmed.indexOf('#');
  const beforeHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
  hashStr = hashIdx >= 0 ? trimmed.slice(hashIdx + 1) : '';

  const qIdx = beforeHash.indexOf('?');
  queryStr = qIdx >= 0 ? beforeHash.slice(qIdx + 1) : '';

  if (!queryStr && !hashStr) return null;

  const qParams = new URLSearchParams(queryStr);
  const hParams = new URLSearchParams(hashStr);

  const error =
    qParams.get('error_description') ??
    qParams.get('error') ??
    hParams.get('error_description') ??
    hParams.get('error') ??
    undefined;
  const tokenHash =
    qParams.get('token_hash') ??
    qParams.get('token') ??
    hParams.get('token_hash') ??
    undefined;
  const code = qParams.get('code') ?? undefined;
  const accessToken = hParams.get('access_token') ?? qParams.get('access_token') ?? undefined;
  const refreshToken = hParams.get('refresh_token') ?? qParams.get('refresh_token') ?? undefined;
  const type = qParams.get('type') ?? hParams.get('type') ?? undefined;

  if (!error && !tokenHash && !code && !(accessToken && refreshToken)) {
    return null;
  }

  return { tokenHash, code, accessToken, refreshToken, type, error };
}

export function mapMobileAuthError(
  err: AuthError | Error | unknown,
  context: 'login' | 'register' | 'recovery_request' | 'recovery_verify' | 'refresh'
): ApiErrorBody {
  const status =
    err && typeof err === 'object' && 'status' in err && typeof err.status === 'number'
      ? err.status
      : undefined;
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code.toLowerCase()
      : '';
  const msg =
    err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
      ? err.message.toLowerCase()
      : '';

  if (status === 429 || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') {
    return {
      code: 'RATE_LIMITED',
      message: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
    };
  }

  if (
    code === 'auth_retryable_fetch_error' ||
    msg.includes('fetch') ||
    msg.includes('network') ||
    msg.includes('abort')
  ) {
    return {
      code: 'NETWORK_UNAVAILABLE',
      message: 'Không thể kết nối dịch vụ xác thực. Vui lòng kiểm tra mạng và thử lại.',
    };
  }

  if (status !== undefined && status >= 500) {
    return {
      code: 'AUTH_UNAVAILABLE',
      message: 'Dịch vụ xác thực tạm thời gián đoạn. Vui lòng thử lại sau.',
    };
  }

  if (context === 'login') {
    if (
      status === 400 ||
      status === 401 ||
      code === 'invalid_credentials' ||
      code === 'email_not_confirmed' ||
      msg.includes('invalid login credentials')
    ) {
      return {
        code: 'AUTH_INVALID_CREDENTIALS',
        message:
          code === 'email_not_confirmed'
            ? 'Tài khoản chưa xác nhận email. Vui lòng kiểm tra hộp thư.'
            : 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
      };
    }
  }

  if (context === 'recovery_verify') {
    return {
      code: 'AUTH_RECOVERY_INVALID',
      message: 'Liên kết hoặc mã khôi phục không hợp lệ, đã được sử dụng hoặc đã hết hạn.',
    };
  }

  if (context === 'refresh') {
    return {
      code: 'UNAUTHENTICATED',
      message: 'Phiên đăng nhập đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.',
    };
  }

  if (status !== undefined && status >= 400 && status < 500) {
    return {
      code: 'AUTH_INPUT_INVALID',
      message:
        code === 'same_password'
          ? 'Mật khẩu mới phải khác mật khẩu hiện tại.'
          : code === 'weak_password' || msg.includes('password')
          ? 'Mật khẩu chưa đáp ứng chính sách bảo mật (tối thiểu 8 ký tự).'
          : 'Thông tin xác thực chưa hợp lệ. Vui lòng kiểm tra lại.',
    };
  }

  return {
    code: 'AUTH_UNAVAILABLE',
    message: 'Dịch vụ xác thực tạm thời không khả dụng.',
  };
}

function decodeJwtExpSec(jwt: string | undefined | null): number | null {
  if (!jwt) return null;
  const parts = jwt.split('.');
  if (parts.length !== 3 || typeof atob !== 'function') return null;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const decoded = atob(padded);
    const payload = JSON.parse(decoded) as { exp?: unknown };
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp : null;
  } catch {
    return null;
  }
}

export function isAccessTokenExpiring(
  jwt: string | undefined | null,
  skewSec = 30,
  nowMs = Date.now()
): boolean {
  const exp = decodeJwtExpSec(jwt);
  if (exp === null) return true;
  return exp <= Math.floor(nowMs / 1000) + skewSec;
}

export interface MobileAuthServiceDeps {
  getBaseUrl: () => string | undefined;
  getPublishableKey: () => string | undefined;
  storage: SafeSessionStorage;
  fetchFn?: typeof fetch;
  autoRefreshToken?: boolean;
  timeoutMs?: number;
  nowMs?: () => number;
}

export interface ProfileApi {
  getMe: () => Promise<ApiResult<Profile>>;
  patchMe: (displayName: string) => Promise<ApiResult<Profile>>;
}

export function createMobileAuthService(deps: MobileAuthServiceDeps) {
  const fetchFn = deps.fetchFn ?? fetch;
  const timeoutMs = deps.timeoutMs ?? MOBILE_AUTH_TIMEOUT_MS;
  const nowMs = deps.nowMs ?? (() => Date.now());
  const autoRefreshToken = deps.autoRefreshToken ?? false;

  let cachedClient: SupabaseClient | null = null;
  let cachedConfigKey = '';
  let refreshPromise: Promise<string | null> | null = null;
  // Giữ tách biệt phiên khôi phục mật khẩu tạm thời để không tự đăng nhập vào ứng dụng chính
  let activeRecoveryTokens: { access_token: string; refresh_token: string } | null = null;

  function readConfig(): { baseUrl: string; publishableKey: string } | null {
    const baseUrl = deps.getBaseUrl()?.trim().replace(/\/+$/, '') ?? '';
    const publishableKey = deps.getPublishableKey()?.trim() ?? '';
    if (!baseUrl || !publishableKey || publishableKey.startsWith('PLACEHOLDER_')) {
      return null;
    }
    try {
      const u = new URL(baseUrl);
      if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1', '10.0.2.2'].includes(u.hostname))) return null;
    } catch {
      return null;
    }
    return { baseUrl, publishableKey };
  }

  function timedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    init?.signal?.addEventListener('abort', () => controller.abort());
    return fetchFn(input, {
      ...init,
      redirect: 'error',
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
  }

  function getClient(): SupabaseClient | null {
    const cfg = readConfig();
    if (!cfg) return null;
    const nextKey = `${cfg.baseUrl}|${cfg.publishableKey}`;
    if (!cachedClient || cachedConfigKey !== nextKey) {
      cachedConfigKey = nextKey;
      cachedClient = createClient(cfg.baseUrl, cfg.publishableKey, {
        auth: {
          storage: deps.storage,
          storageKey: SUPABASE_AUTH_STORAGE_KEY,
          persistSession: true,
          autoRefreshToken,
          detectSessionInUrl: false,
        },
        global: {
          fetch: timedFetch,
        },
      });
    }
    return cachedClient;
  }

  /** Tạo client tạm không ghi vào SecureStore chính cho thao tác khôi phục mật khẩu. */
  function createEphemeralRecoveryClient(): SupabaseClient | null {
    const cfg = readConfig();
    if (!cfg) return null;
    return createClient(cfg.baseUrl, cfg.publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: timedFetch,
      },
    });
  }

  async function purgeLegacyDemoArtifacts(): Promise<void> {
    await deps.storage.removeItem(LEGACY_DEMO_SESSION_KEY).catch(() => {});
    await deps.storage.removeItem(LEGACY_ACCESS_TOKEN_KEY).catch(() => {});
  }

  async function clearLocalSessionOnly(): Promise<void> {
    await purgeLegacyDemoArtifacts();
    await deps.storage.removeItem(SUPABASE_AUTH_STORAGE_KEY).catch(() => {});
    // Reset client instance in-memory cache so stale session is never reused
    cachedClient = null;
    cachedConfigKey = '';
  }

  async function refreshAccessToken(): Promise<string | null> {
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
      const supabase = getClient();
      if (!supabase) return null;
      try {
        const { data: current } = await supabase.auth.getSession();
        const rt = current.session?.refresh_token;
        if (!rt) {
          await clearLocalSessionOnly();
          return null;
        }
        const { data, error } = await supabase.auth.refreshSession({ refresh_token: rt });
        if (error || !data.session?.access_token) {
          const mapped = mapMobileAuthError(error, 'refresh');
          if (mapped.code === 'UNAUTHENTICATED') {
            await clearLocalSessionOnly();
          }
          return null;
        }
        return data.session.access_token;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
    return refreshPromise;
  }

  async function getAccessToken(): Promise<string | null> {
    const supabase = getClient();
    if (!supabase) return null;
    try {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) return null;
      if (isAccessTokenExpiring(session.access_token, 30, nowMs())) {
        return await refreshAccessToken();
      }
      return session.access_token;
    } catch {
      return null;
    }
  }

  return {
    isConfigured: () => Boolean(readConfig()),
    purgeLegacyDemoArtifacts,
    clearLocalSessionOnly,
    getAccessToken,
    refreshAccessToken,

    async restoreSession(profileApi: ProfileApi): Promise<
      | { status: 'guest'; sessionExpired: boolean }
      | { status: 'authenticated'; profile: Profile }
      | { status: 'error'; message: string }
    > {
      await purgeLegacyDemoArtifacts();
      const supabase = getClient();
      if (!supabase) {
        return { status: 'guest', sessionExpired: false };
      }

      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) {
        return { status: 'guest', sessionExpired: false };
      }

      let token: string | null = data.session.access_token;
      if (isAccessTokenExpiring(token, 30, nowMs())) {
        token = await refreshAccessToken();
        if (!token) {
          return { status: 'guest', sessionExpired: true };
        }
      }

      const meRes = await profileApi.getMe();
      if (!meRes.ok) {
        if (meRes.status === 401) {
          await clearLocalSessionOnly();
          return { status: 'guest', sessionExpired: true };
        }
        return { status: 'error', message: describeApiError(meRes.error) };
      }

      return { status: 'authenticated', profile: meRes.data };
    },

    async signIn(
      email: string,
      password: string,
      profileApi: ProfileApi
    ): Promise<
      | { ok: true; profile: Profile }
      | { ok: false; error: ApiErrorBody; message: string }
    > {
      await purgeLegacyDemoArtifacts();
      const cleanEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !password) {
        const err: ApiErrorBody = {
          code: 'AUTH_INPUT_INVALID',
          message: 'Vui lòng nhập email hợp lệ và mật khẩu.',
        };
        return { ok: false, error: err, message: err.message };
      }

      const supabase = getClient();
      if (!supabase) {
        const err: ApiErrorBody = {
          code: 'AUTH_UNAVAILABLE',
          message:
            'Chưa cấu hình Supabase Auth (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
        };
        return { ok: false, error: err, message: err.message };
      }

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error || !data.session) {
          const mapped = mapMobileAuthError(error, 'login');
          return { ok: false, error: mapped, message: describeApiError(mapped) };
        }

        const meRes = await profileApi.getMe();
        if (!meRes.ok) {
          if (meRes.status === 401) {
            await clearLocalSessionOnly();
          }
          return {
            ok: false,
            error: meRes.error,
            message: describeApiError(meRes.error),
          };
        }

        return { ok: true, profile: meRes.data };
      } catch (err) {
        const mapped = mapMobileAuthError(err, 'login');
        return { ok: false, error: mapped, message: describeApiError(mapped) };
      }
    },

    async signUp(
      input: {
        displayName: string;
        email: string;
        password: string;
        emailRedirectTo?: string;
      },
      profileApi: ProfileApi
    ): Promise<
      | { ok: true; requiresEmailConfirmation: boolean; profile: Profile | null }
      | { ok: false; error: ApiErrorBody; message: string }
    > {
      await purgeLegacyDemoArtifacts();
      const displayName = input.displayName.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      if (displayName.length < 2 || displayName.length > 120 || /\p{Cc}/u.test(displayName) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || input.password.length < 8) {
        const err: ApiErrorBody = {
          code: 'AUTH_INPUT_INVALID',
          message: 'Vui lòng nhập tên 2–120 ký tự, email hợp lệ và mật khẩu từ 8 ký tự.',
        };
        return { ok: false, error: err, message: err.message };
      }

      const supabase = getClient();
      if (!supabase) {
        const err: ApiErrorBody = {
          code: 'AUTH_UNAVAILABLE',
          message:
            'Chưa cấu hình Supabase Auth (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
        };
        return { ok: false, error: err, message: err.message };
      }

      try {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: input.password,
          options: {
            data: { display_name: displayName },
            ...(input.emailRedirectTo ? { emailRedirectTo: input.emailRedirectTo } : {}),
          },
        });

        if (error) {
          const code = (error.code ?? '').toLowerCase();
          const msg = (error.message ?? '').toLowerCase();
          if (code === 'user_already_exists' || msg.includes('user already registered')) {
            return { ok: true, requiresEmailConfirmation: true, profile: null };
          }
          const mapped = mapMobileAuthError(error, 'register');
          return { ok: false, error: mapped, message: describeApiError(mapped) };
        }

        if (!data.session) {
          return { ok: true, requiresEmailConfirmation: true, profile: null };
        }

        const initMe = await profileApi.getMe();
        if (!initMe.ok) {
          return {
            ok: false,
            error: initMe.error,
            message: describeApiError(initMe.error),
          };
        }

        let finalProfile = initMe.data;
        if (displayName && finalProfile.display_name === null) {
          const patched = await profileApi.patchMe(displayName);
          if (!patched.ok) return { ok: false, error: patched.error, message: describeApiError(patched.error) };
          finalProfile = patched.data;
        }

        return { ok: true, requiresEmailConfirmation: false, profile: finalProfile };
      } catch (err) {
        const mapped = mapMobileAuthError(err, 'register');
        return { ok: false, error: mapped, message: describeApiError(mapped) };
      }
    },

    async requestPasswordRecovery(
      email: string,
      redirectTo: string
    ): Promise<{ ok: true } | { ok: false; error: ApiErrorBody; message: string }> {
      const cleanEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        const err: ApiErrorBody = { code: 'AUTH_INPUT_INVALID', message: 'Email không hợp lệ.' };
        return { ok: false, error: err, message: err.message };
      }

      const supabase = createEphemeralRecoveryClient();
      if (!supabase) {
        const err: ApiErrorBody = {
          code: 'AUTH_UNAVAILABLE',
          message:
            'Chưa cấu hình Supabase Auth (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
        };
        return { ok: false, error: err, message: err.message };
      }

      try {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
        if (error) {
          const mapped = mapMobileAuthError(error, 'recovery_request');
          if (
            mapped.code === 'RATE_LIMITED' ||
            mapped.code === 'AUTH_UNAVAILABLE' ||
            mapped.code === 'NETWORK_UNAVAILABLE'
          ) {
            return { ok: false, error: mapped, message: describeApiError(mapped) };
          }
        }
        return { ok: true };
      } catch (err) {
        const mapped = mapMobileAuthError(err, 'recovery_request');
        return { ok: false, error: mapped, message: describeApiError(mapped) };
      }
    },

    async establishRecoverySession(
      payload: RecoveryDeepLinkPayload
    ): Promise<{ ok: true } | { ok: false; error: ApiErrorBody; message: string }> {
      activeRecoveryTokens = null;

      if (payload.error || (payload.type && payload.type !== 'recovery')) {
        const err: ApiErrorBody = {
          code: 'AUTH_RECOVERY_INVALID',
          message: 'Liên kết khôi phục không hợp lệ, đã được sử dụng hoặc đã hết hạn.',
        };
        return { ok: false, error: err, message: err.message };
      }

      const recoveryClient = createEphemeralRecoveryClient();
      if (!recoveryClient) {
        const err: ApiErrorBody = {
          code: 'AUTH_UNAVAILABLE',
          message:
            'Chưa cấu hình Supabase Auth (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
        };
        return { ok: false, error: err, message: err.message };
      }

      try {
        if (payload.tokenHash && payload.tokenHash.trim()) {
          const { data, error } = await recoveryClient.auth.verifyOtp({
            token_hash: payload.tokenHash.trim(),
            type: 'recovery',
          });
          if (error || !data.session) {
            const mapped = mapMobileAuthError(error, 'recovery_verify');
            return { ok: false, error: mapped, message: describeApiError(mapped) };
          }
          activeRecoveryTokens = {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          };
          return { ok: true };
        }

        if (payload.accessToken && payload.refreshToken) {
          if (payload.type !== 'recovery') {
            const err: ApiErrorBody = {
              code: 'AUTH_RECOVERY_INVALID',
              message: 'Liên kết này không phải phiên khôi phục mật khẩu hợp lệ.',
            };
            return { ok: false, error: err, message: err.message };
          }
          const { data, error } = await recoveryClient.auth.setSession({
            access_token: payload.accessToken.trim(),
            refresh_token: payload.refreshToken.trim(),
          });
          if (error || !data.session) {
            const mapped = mapMobileAuthError(error, 'recovery_verify');
            return { ok: false, error: mapped, message: describeApiError(mapped) };
          }
          activeRecoveryTokens = {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          };
          return { ok: true };
        }

        if (payload.code && payload.code.trim()) {
          // Thử qua client chính (nếu PKCE verifier lưu trong SecureStore của cùng thiết bị) rồi fallback sang recoveryClient
          const primaryClient = getClient() ?? recoveryClient;
          const { data, error } = await primaryClient.auth.exchangeCodeForSession(
            payload.code.trim()
          );
          if (error || !data.session) {
            const mapped = mapMobileAuthError(error, 'recovery_verify');
            return { ok: false, error: mapped, message: describeApiError(mapped) };
          }
          activeRecoveryTokens = {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          };
          // Xóa ngay khỏi SecureStore chính để phiên khôi phục không biến thành phiên đăng nhập thường trực
          await clearLocalSessionOnly();
          return { ok: true };
        }

        const err: ApiErrorBody = {
          code: 'AUTH_RECOVERY_INVALID',
          message: 'Thiếu mã xác minh khôi phục mật khẩu.',
        };
        return { ok: false, error: err, message: err.message };
      } catch (err) {
        const mapped = mapMobileAuthError(err, 'recovery_verify');
        return { ok: false, error: mapped, message: describeApiError(mapped) };
      }
    },

    hasActiveRecoverySession: () => Boolean(activeRecoveryTokens),

    clearRecoverySession: () => {
      activeRecoveryTokens = null;
    },

    async completePasswordReset(
      newPassword: string
    ): Promise<{ ok: true } | { ok: false; error: ApiErrorBody; message: string }> {
      if (!newPassword || newPassword.length < 8) {
        const err: ApiErrorBody = {
          code: 'AUTH_INPUT_INVALID',
          message: 'Mật khẩu mới cần ít nhất 8 ký tự.',
        };
        return { ok: false, error: err, message: err.message };
      }
      if (!activeRecoveryTokens) {
        const err: ApiErrorBody = {
          code: 'AUTH_RECOVERY_INVALID',
          message: 'Phiên khôi phục mật khẩu không tồn tại hoặc đã hết hạn.',
        };
        return { ok: false, error: err, message: err.message };
      }

      const recoveryClient = createEphemeralRecoveryClient();
      if (!recoveryClient) {
        const err: ApiErrorBody = {
          code: 'AUTH_UNAVAILABLE',
          message: 'Dịch vụ xác thực chưa được cấu hình.',
        };
        return { ok: false, error: err, message: err.message };
      }

      try {
        const { data: sessData, error: sessErr } = await recoveryClient.auth.setSession(
          activeRecoveryTokens
        );
        if (sessErr || !sessData.session) {
          activeRecoveryTokens = null;
          const mapped = mapMobileAuthError(sessErr, 'recovery_verify');
          return { ok: false, error: mapped, message: describeApiError(mapped) };
        }

        const { error: updErr } = await recoveryClient.auth.updateUser({
          password: newPassword,
        });
        if (updErr) {
          const code = (updErr.code ?? '').toLowerCase();
          if (code === 'same_password' || code === 'weak_password') {
            const mapped = mapMobileAuthError(updErr, 'register');
            return { ok: false, error: mapped, message: describeApiError(mapped) };
          }
          activeRecoveryTokens = null;
          const mapped = mapMobileAuthError(updErr, 'recovery_verify');
          return { ok: false, error: mapped, message: describeApiError(mapped) };
        }

        const tokenToRevoke = sessData.session.access_token;
        activeRecoveryTokens = null;
        await recoveryClient.auth.admin.signOut(tokenToRevoke, 'local').catch(() => {});
        return { ok: true };
      } catch (err) {
        activeRecoveryTokens = null;
        const mapped = mapMobileAuthError(err, 'recovery_verify');
        return { ok: false, error: mapped, message: describeApiError(mapped) };
      }
    },

    async signOut(): Promise<{
      signedOut: true;
      revocationConfirmed: boolean;
      code?: 'AUTH_REVOCATION_UNCONFIRMED';
    }> {
      activeRecoveryTokens = null;
      const supabase = getClient();
      if (!supabase) {
        await clearLocalSessionOnly();
        return {
          signedOut: true,
          revocationConfirmed: false,
          code: 'AUTH_REVOCATION_UNCONFIRMED',
        };
      }

      try {
        // signOut({ scope: 'local' }) của @supabase/auth-js xóa phiên local trước rồi gọi POST /logout?scope=local
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        await clearLocalSessionOnly();
        if (error) {
          return {
            signedOut: true,
            revocationConfirmed: false,
            code: 'AUTH_REVOCATION_UNCONFIRMED',
          };
        }
        return { signedOut: true, revocationConfirmed: true };
      } catch {
        await clearLocalSessionOnly();
        return {
          signedOut: true,
          revocationConfirmed: false,
          code: 'AUTH_REVOCATION_UNCONFIRMED',
        };
      }
    },
  };
}
