// ============================================================
// SMARTSHOP AI WEB — SERVER-SIDE SUPABASE AUTH SDK ADAPTER
// Sử dụng @supabase/supabase-js@2.119.2 với persistSession: false
// Ánh xạ đúng mã lỗi theo API-DESIGN-v1.0.md §3 & SRS UC-01
// ============================================================

import { createClient, type AuthError, type Session } from '@supabase/supabase-js';
import { parseTrustedSupabaseOrigin } from '../api/routing';
import { parseAllowedWebOrigins } from './cookie-config';
import { signupConfirmationRedirect } from '../../../../shared/signup-confirmation';

export const AUTH_TIMEOUT_MS = 14_000;

export interface WebSupabaseConfig {
  supabaseOrigin: string;
  publishableKey: string;
}

export interface AuthAdapterError {
  status: number;
  code:
    | 'AUTH_INVALID_CREDENTIALS'
    | 'AUTH_INPUT_INVALID'
    | 'AUTH_RECOVERY_INVALID'
    | 'RATE_LIMITED'
    | 'AUTH_UNAVAILABLE';
  message: string;
  retryAfterSec?: number | null;
}

export type AuthOperationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AuthAdapterError };

export interface ServerAuthDeps {
  env?: Record<string, string | undefined>;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export function readWebSupabaseConfig(
  env: Record<string, string | undefined> = process.env
): WebSupabaseConfig | null {
  const rawUrl = env.NEXT_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL;
  const rawKey =
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    env.SUPABASE_PUBLISHABLE_KEY ??
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const supabaseOrigin = parseTrustedSupabaseOrigin(rawUrl);
  const publishableKey = rawKey?.trim() ?? '';
  if (!supabaseOrigin || !publishableKey || /^(PLACEHOLDER_|sb_secret_)/i.test(publishableKey)) {
    return null;
  }
  return { supabaseOrigin, publishableKey };
}

function createTimedFetch(baseFetch: typeof fetch, timeoutMs: number): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    init?.signal?.addEventListener('abort', () => controller.abort());
    try {
      return await baseFetch(input, {
        ...init,
        redirect: 'error',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };
}

export function createServerSupabaseAuthClient(
  config: WebSupabaseConfig,
  deps?: ServerAuthDeps
) {
  const fetchFn = createTimedFetch(deps?.fetchFn ?? fetch, deps?.timeoutMs ?? AUTH_TIMEOUT_MS);
  return createClient(config.supabaseOrigin, config.publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: fetchFn,
    },
  });
}

function notConfiguredError(): AuthAdapterError {
  return {
    status: 503,
    code: 'AUTH_UNAVAILABLE',
    message:
      'Dịch vụ xác thực chưa được cấu hình (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
  };
}

export function mapSupabaseAuthError(
  err: AuthError | Error | unknown,
  context: 'login' | 'register' | 'recovery_request' | 'recovery_verify' | 'refresh'
): AuthAdapterError {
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
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
    };
  }

  if (
    code === 'auth_retryable_fetch_error' ||
    msg.includes('fetch') ||
    msg.includes('network') ||
    msg.includes('abort') ||
    (status !== undefined && status >= 500)
  ) {
    return {
      status: 503,
      code: 'AUTH_UNAVAILABLE',
      message: 'Dịch vụ xác thực tạm thời gián đoạn hoặc mất kết nối. Vui lòng thử lại.',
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
        status: 401,
        code: 'AUTH_INVALID_CREDENTIALS',
        message:
          code === 'email_not_confirmed'
            ? 'Tài khoản chưa xác nhận email. Vui lòng kiểm tra hộp thư trước khi đăng nhập.'
            : 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
      };
    }
  }

  if (context === 'recovery_verify') {
    return {
      status: 401,
      code: 'AUTH_RECOVERY_INVALID',
      message: 'Liên kết khôi phục không hợp lệ, đã được sử dụng hoặc đã hết hạn.',
    };
  }

  if (context === 'refresh') {
    return {
      status: 401,
      code: 'AUTH_INVALID_CREDENTIALS',
      message: 'Phiên đăng nhập đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.',
    };
  }

  if (status !== undefined && status >= 400 && status < 500) {
    return {
      status: 400,
      code: 'AUTH_INPUT_INVALID',
      message:
        code === 'weak_password' || msg.includes('password')
          ? 'Mật khẩu chưa đáp ứng chính sách bảo mật (tối thiểu 8 ký tự).'
          : 'Thông tin gửi lên không hợp lệ. Vui lòng kiểm tra lại.',
    };
  }

  return {
    status: 503,
    code: 'AUTH_UNAVAILABLE',
    message: 'Không thể kết nối dịch vụ xác thực. Vui lòng thử lại sau.',
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signInWithEmailPassword(
  input: { email: string; password: string },
  deps?: ServerAuthDeps
): Promise<AuthOperationResult<{ session: Session }>> {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || !input.password) {
    return {
      ok: false,
      error: {
        status: 400,
        code: 'AUTH_INPUT_INVALID',
        message: 'Vui lòng nhập email hợp lệ và mật khẩu.',
      },
    };
  }

  const config = readWebSupabaseConfig(deps?.env);
  if (!config) return { ok: false, error: notConfiguredError() };

  try {
    const supabase = createServerSupabaseAuthClient(config, deps);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });
    if (error || !data.session) {
      return { ok: false, error: mapSupabaseAuthError(error, 'login') };
    }
    return { ok: true, data: { session: data.session } };
  } catch (err) {
    return { ok: false, error: mapSupabaseAuthError(err, 'login') };
  }
}

export async function signUpWithEmailPassword(
  input: { email: string; password: string; displayName: string; emailRedirectTo?: string },
  deps?: ServerAuthDeps
): Promise<
  AuthOperationResult<{
    session: Session | null;
    requiresEmailConfirmation: boolean;
  }>
> {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  if (displayName.length < 2 || displayName.length > 120 || /\p{Cc}/u.test(displayName)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: 'AUTH_INPUT_INVALID',
        message: 'Tên hiển thị phải có từ 2 đến 120 ký tự.',
      },
    };
  }
  if (!EMAIL_RE.test(email) || input.password.length < 8) {
    return {
      ok: false,
      error: {
        status: 400,
        code: 'AUTH_INPUT_INVALID',
        message: 'Vui lòng nhập email hợp lệ và mật khẩu tối thiểu 8 ký tự.',
      },
    };
  }

  const config = readWebSupabaseConfig(deps?.env);
  if (!config) return { ok: false, error: notConfiguredError() };

  try {
    const supabase = createServerSupabaseAuthClient(config, deps);
    const { data, error } = await supabase.auth.signUp({
      email,
      password: input.password,
      options: {
        data: { display_name: displayName },
        ...(input.emailRedirectTo ? { emailRedirectTo: signupConfirmationRedirect(config.supabaseOrigin, input.emailRedirectTo) } : {}),
      },
    });

    if (error) {
      const errCode = (error.code ?? '').toLowerCase();
      const errMsg = (error.message ?? '').toLowerCase();
      // API-DESIGN-v1.0 §3: Phản hồi công khai trung tính khi có thể lộ tài khoản đã tồn tại
      if (errCode === 'user_already_exists' || errMsg.includes('user already registered')) {
        return {
          ok: true,
          data: {
            session: null,
            requiresEmailConfirmation: true,
          },
        };
      }
      return { ok: false, error: mapSupabaseAuthError(error, 'register') };
    }

    return {
      ok: true,
      data: {
        session: data.session ?? null,
        requiresEmailConfirmation: !data.session,
      },
    };
  } catch (err) {
    return { ok: false, error: mapSupabaseAuthError(err, 'register') };
  }
}

export async function requestPasswordRecovery(
  input: { email: string; requestUrl: string },
  deps?: ServerAuthDeps
): Promise<AuthOperationResult<{ accepted: true }>> {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: 'AUTH_INPUT_INVALID',
        message: 'Email không hợp lệ.',
      },
    };
  }

  const config = readWebSupabaseConfig(deps?.env);
  if (!config) return { ok: false, error: notConfiguredError() };

  const allowedOrigins = parseAllowedWebOrigins(
    input.requestUrl,
    (deps?.env ?? process.env).SMARTSHOP_ALLOWED_ORIGINS
  );
  let redirectOrigin: string;
  try {
    redirectOrigin = new URL(input.requestUrl).origin;
  } catch {
    return {
      ok: false,
      error: {
        status: 400,
        code: 'AUTH_INPUT_INVALID',
        message: 'Đích chuyển hướng khôi phục mật khẩu không hợp lệ.',
      },
    };
  }

  if (!allowedOrigins.has(redirectOrigin)) {
    return {
      ok: false,
      error: {
        status: 400,
        code: 'AUTH_INPUT_INVALID',
        message: 'Đích chuyển hướng nằm ngoài danh sách cho phép.',
      },
    };
  }

  const redirectTo = `${redirectOrigin}/dat-lai-mat-khau`;

  try {
    const supabase = createServerSupabaseAuthClient(config, deps);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) {
      const mapped = mapSupabaseAuthError(error, 'recovery_request');
      // Giữ phản hồi trung tính trừ khi bị giới hạn tần suất (429) hoặc dịch vụ sập (503)
      if (mapped.code === 'RATE_LIMITED' || mapped.code === 'AUTH_UNAVAILABLE') {
        return { ok: false, error: mapped };
      }
    }
    return { ok: true, data: { accepted: true } };
  } catch (err) {
    return { ok: false, error: mapSupabaseAuthError(err, 'recovery_request') };
  }
}

export async function establishRecoverySession(
  input: {
    tokenHash?: string;
    code?: string;
    accessToken?: string;
    refreshToken?: string;
    type?: string;
  },
  deps?: ServerAuthDeps
): Promise<AuthOperationResult<{ access_token: string; refresh_token: string }>> {
  const config = readWebSupabaseConfig(deps?.env);
  if (!config) return { ok: false, error: notConfiguredError() };

  try {
    const supabase = createServerSupabaseAuthClient(config, deps);

    if (input.tokenHash && input.tokenHash.trim()) {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: input.tokenHash.trim(),
        type: 'recovery',
      });
      if (error || !data.session) {
        return { ok: false, error: mapSupabaseAuthError(error, 'recovery_verify') };
      }
      return {
        ok: true,
        data: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        },
      };
    }

    if (input.accessToken && input.refreshToken) {
      if (input.type && input.type !== 'recovery') {
        return {
          ok: false,
          error: {
            status: 401,
            code: 'AUTH_RECOVERY_INVALID',
            message: 'Phiên xác thực không phải phiên khôi phục mật khẩu hợp lệ.',
          },
        };
      }
      const { data, error } = await supabase.auth.setSession({
        access_token: input.accessToken.trim(),
        refresh_token: input.refreshToken.trim(),
      });
      if (error || !data.session) {
        return { ok: false, error: mapSupabaseAuthError(error, 'recovery_verify') };
      }
      return {
        ok: true,
        data: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        },
      };
    }

    if (input.code && input.code.trim()) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(input.code.trim());
      if (error || !data.session) {
        return { ok: false, error: mapSupabaseAuthError(error, 'recovery_verify') };
      }
      return {
        ok: true,
        data: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        },
      };
    }

    return {
      ok: false,
      error: {
        status: 401,
        code: 'AUTH_RECOVERY_INVALID',
        message: 'Thiếu mã xác thực khôi phục mật khẩu. Vui lòng mở lại liên kết từ email.',
      },
    };
  } catch (err) {
    return { ok: false, error: mapSupabaseAuthError(err, 'recovery_verify') };
  }
}

export async function resetPasswordWithRecoveryToken(
  input: {
    recoverySession: { access_token: string; refresh_token: string } | null;
    newPassword: string;
  },
  deps?: ServerAuthDeps
): Promise<AuthOperationResult<{ updated: true }>> {
  if (!input.newPassword || input.newPassword.length < 8) {
    return {
      ok: false,
      error: {
        status: 400,
        code: 'AUTH_INPUT_INVALID',
        message: 'Mật khẩu mới phải có ít nhất 8 ký tự.',
      },
    };
  }
  if (!input.recoverySession) {
    return {
      ok: false,
      error: {
        status: 401,
        code: 'AUTH_RECOVERY_INVALID',
        message: 'Phiên khôi phục mật khẩu không tồn tại hoặc đã hết hạn.',
      },
    };
  }

  const config = readWebSupabaseConfig(deps?.env);
  if (!config) return { ok: false, error: notConfiguredError() };

  try {
    const supabase = createServerSupabaseAuthClient(config, deps);
    const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
      access_token: input.recoverySession.access_token,
      refresh_token: input.recoverySession.refresh_token,
    });
    if (sessionError || !sessionData.session) {
      return { ok: false, error: mapSupabaseAuthError(sessionError, 'recovery_verify') };
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: input.newPassword,
    });
    if (updateError) {
      const code = (updateError.code ?? '').toLowerCase();
      if (code === 'same_password' || code === 'weak_password') {
        return {
          ok: false,
          error: {
            status: 400,
            code: 'AUTH_INPUT_INVALID',
            message:
              code === 'same_password'
                ? 'Mật khẩu mới phải khác mật khẩu hiện tại.'
                : 'Mật khẩu mới chưa đáp ứng yêu cầu bảo mật.',
          },
        };
      }
      return { ok: false, error: mapSupabaseAuthError(updateError, 'recovery_verify') };
    }

    // Thu hồi ngay phiên khôi phục để token không thể dùng lại
    await supabase.auth.admin.signOut(sessionData.session.access_token, 'local').catch(() => {});

    return { ok: true, data: { updated: true } };
  } catch (err) {
    return { ok: false, error: mapSupabaseAuthError(err, 'recovery_verify') };
  }
}

export async function refreshServerSession(
  refreshToken: string,
  deps?: ServerAuthDeps
): Promise<AuthOperationResult<{ session: Session }>> {
  if (!refreshToken.trim()) {
    return {
      ok: false,
      error: {
        status: 401,
        code: 'AUTH_INVALID_CREDENTIALS',
        message: 'Phiên đăng nhập không tồn tại.',
      },
    };
  }
  const config = readWebSupabaseConfig(deps?.env);
  if (!config) return { ok: false, error: notConfiguredError() };

  try {
    const supabase = createServerSupabaseAuthClient(config, deps);
    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: refreshToken.trim(),
    });
    if (error || !data.session) {
      return { ok: false, error: mapSupabaseAuthError(error, 'refresh') };
    }
    return { ok: true, data: { session: data.session } };
  } catch (err) {
    return { ok: false, error: mapSupabaseAuthError(err, 'refresh') };
  }
}

export async function revokeServerSession(
  accessToken: string | undefined,
  refreshToken: string | undefined,
  deps?: ServerAuthDeps
): Promise<{ revocationConfirmed: boolean }> {
  const config = readWebSupabaseConfig(deps?.env);
  if (!config) {
    return { revocationConfirmed: false };
  }
  if (!accessToken && !refreshToken) {
    return { revocationConfirmed: true };
  }

  try {
    const supabase = createServerSupabaseAuthClient(config, deps);
    let jwtToRevoke = accessToken;

    if (!jwtToRevoke && refreshToken) {
      const refreshed = await supabase.auth.refreshSession({ refresh_token: refreshToken });
      if (refreshed.error) {
        const status = refreshed.error.status;
        // Nếu refresh token đã bị thu hồi / hết hạn trước đó thì coi như phía server không còn hiệu lực refresh
        if (status === 400 || status === 401 || status === 403) {
          return { revocationConfirmed: true };
        }
        return { revocationConfirmed: false };
      }
      jwtToRevoke = refreshed.data.session?.access_token;
    }

    if (!jwtToRevoke) return { revocationConfirmed: false };

    const { error } = await supabase.auth.admin.signOut(jwtToRevoke, 'local');
    if (!error) return { revocationConfirmed: true };

    const status = 'status' in error && typeof error.status === 'number' ? error.status : 0;
    if (status === 401 || status === 403 || status === 404) {
      // Phiên đã kết thúc trên GoTrue
      return { revocationConfirmed: true };
    }
    return { revocationConfirmed: false };
  } catch {
    return { revocationConfirmed: false };
  }
}
