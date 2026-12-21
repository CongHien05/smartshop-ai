import test from 'node:test';
import assert from 'node:assert/strict';

import { executeApiV1Proxy } from '../api/bff-proxy';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_HEADER_NAME,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  generateCsrfToken,
} from '../auth/cookie-config';
import {
  establishRecoverySession,
  requestPasswordRecovery,
  resetPasswordWithRecoveryToken,
  revokeServerSession,
  signInWithEmailPassword,
  signUpWithEmailPassword,
} from '../auth/supabase-server';
import { hasRequiredRole, resolvePostLoginRedirect } from '../auth/rbac';

const TEST_ENV = {
  NODE_ENV: 'test',
  NEXT_PUBLIC_SUPABASE_URL: 'https://fflaqgakytndxbmrhlkt.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_testkey_1234567890',
  SMARTSHOP_ALLOWED_ORIGINS: 'http://localhost:3000',
};

function makeFakeJwt(expEpochSec: number, sub = '11111111-1111-4111-8111-111111111111'): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub, exp: expEpochSec, role: 'authenticated', aud: 'authenticated' })
  ).toString('base64url');
  return `${header}.${payload}.sig`;
}

function makeSupabaseUser(id = '11111111-1111-4111-8111-111111111111', email = 'user@example.com') {
  return {
    id,
    aud: 'authenticated',
    role: 'authenticated',
    email,
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-12-20T00:00:00Z',
  };
}

test('T002 BFF Proxy: blocks unapproved routes, path traversal, wrong Origin, and missing CSRF', async () => {
  const csrf = generateCsrfToken();

  // 1. Đường dẫn ngoài danh sách cho phép -> 404 trước khi chạm upstream
  const unknownRes = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/internal-secret'),
    routeSegments: ['internal-secret'],
    cookies: { get: () => undefined },
    deps: {
      env: TEST_ENV,
      fetchFn: async () => {
        throw new Error('Must not call upstream for unapproved route');
      },
    },
  });
  assert.equal(unknownRes.status, 404);
  assert.equal(JSON.parse(unknownRes.bodyText!).error.code, 'NOT_FOUND');

  // 2. Path traversal -> 404
  const traversalRes = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/products/..'),
    routeSegments: ['products', '..'],
    cookies: { get: () => undefined },
    deps: { env: TEST_ENV },
  });
  assert.equal(traversalRes.status, 404);

  // 3. Cross-origin POST -> 403 FORBIDDEN
  const wrongOriginRes = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/me', {
      method: 'PATCH',
      headers: {
        Origin: 'https://attacker.example',
        [CSRF_HEADER_NAME]: csrf,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ display_name: 'Hacker' }),
    }),
    routeSegments: ['me'],
    cookies: { get: (k) => (k === CSRF_TOKEN_COOKIE ? csrf : undefined) },
    deps: { env: TEST_ENV },
  });
  assert.equal(wrongOriginRes.status, 403);
  assert.equal(JSON.parse(wrongOriginRes.bodyText!).error.code, 'FORBIDDEN');

  // 4. Thiếu X-CSRF-Token trên PATCH -> 403 FORBIDDEN
  const missingCsrfRes = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/me', {
      method: 'PATCH',
      headers: {
        Origin: 'http://localhost:3000',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ display_name: 'No CSRF' }),
    }),
    routeSegments: ['me'],
    cookies: { get: (k) => (k === CSRF_TOKEN_COOKIE ? csrf : undefined) },
    deps: { env: TEST_ENV },
  });
  assert.equal(missingCsrfRes.status, 403);
  assert.equal(JSON.parse(missingCsrfRes.bodyText!).error.code, 'FORBIDDEN');
});

test('T002 BFF Proxy: blocks untrusted non-Supabase upstream URL to prevent token exfiltration', async () => {
  const jwt = makeFakeJwt(Math.floor(Date.now() / 1000) + 3600);
  const res = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/me'),
    routeSegments: ['me'],
    cookies: { get: (k) => (k === ACCESS_TOKEN_COOKIE ? jwt : undefined) },
    deps: {
      env: {
        ...TEST_ENV,
        NEXT_PUBLIC_SUPABASE_URL: 'https://evil-exfil.example.com',
      },
      fetchFn: async () => {
        throw new Error('Must never forward JWT to untrusted external domain');
      },
    },
  });
  assert.equal(res.status, 503);
  assert.equal(JSON.parse(res.bodyText!).error.code, 'SERVICE_UNAVAILABLE');
});

test('T002 BFF Proxy: public routes omit user JWT, private routes simulate 200/401/403 and normalize relay errors', async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const validJwt = makeFakeJwt(nowSec + 3600);
  const csrf = generateCsrfToken();

  // 1. Route PUB (GET /products) không đính kèm Authorization kể cả khi trình duyệt có cookie phiên
  let pubHeaders: Record<string, string> = {};
  let pubUrl = '';
  const pubRes = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/products?q=ao'),
    routeSegments: ['products'],
    cookies: { get: (k) => (k === ACCESS_TOKEN_COOKIE ? validJwt : undefined) },
    deps: {
      env: TEST_ENV,
      fetchFn: async (input, init) => {
        pubUrl = String(input);
        pubHeaders = (init?.headers ?? {}) as Record<string, string>;
        return new Response(JSON.stringify({ data: { items: [], next_cursor: null } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-pub-200' },
        });
      },
    },
  });
  assert.equal(pubRes.status, 200);
  assert.equal(
    pubUrl,
    'https://fflaqgakytndxbmrhlkt.supabase.co/functions/v1/api-v1-public/products?q=ao'
  );
  assert.equal(pubHeaders.Authorization, undefined);
  assert.equal(pubHeaders.apikey, TEST_ENV.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  // 2. Private route không có phiên -> 401 UNAUTHENTICATED
  const unauthRes = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/me'),
    routeSegments: ['me'],
    cookies: { get: () => undefined },
    deps: { env: TEST_ENV },
  });
  assert.equal(unauthRes.status, 401);
  assert.equal(JSON.parse(unauthRes.bodyText!).error.code, 'UNAUTHENTICATED');

  // 3. Private PATCH /me có phiên + CSRF hợp lệ -> 200
  const patchRes = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/me', {
      method: 'PATCH',
      headers: {
        Origin: 'http://localhost:3000',
        [CSRF_HEADER_NAME]: csrf,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ display_name: 'Nguyễn Minh Anh' }),
    }),
    routeSegments: ['me'],
    cookies: {
      get: (k) => {
        if (k === ACCESS_TOKEN_COOKIE) return validJwt;
        if (k === CSRF_TOKEN_COOKIE) return csrf;
        return undefined;
      },
    },
    deps: {
      env: TEST_ENV,
      fetchFn: async (_input, init) => {
        const h = (init?.headers ?? {}) as Record<string, string>;
        assert.equal(h.Authorization, `Bearer ${validJwt}`);
        return new Response(
          JSON.stringify({
            data: { id: 'u1', display_name: 'Nguyễn Minh Anh', roles: ['customer'] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-me-200' } }
        );
      },
    },
  });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.headers['Cache-Control'], 'no-store');

  // 4. Chuẩn hóa lỗi 403 từ Kong Relay không có vỏ JSON chuẩn { error }
  const relay403 = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/admin/users'),
    routeSegments: ['admin', 'users'],
    cookies: { get: (k) => (k === ACCESS_TOKEN_COOKIE ? validJwt : undefined) },
    deps: {
      env: TEST_ENV,
      fetchFn: async () =>
        new Response(JSON.stringify({ message: 'Forbidden by gateway' }), { status: 403 }),
    },
  });
  assert.equal(relay403.status, 403);
  assert.equal(JSON.parse(relay403.bodyText!).error.code, 'FORBIDDEN');
});

test('T002/T022 Server Session Refresh: proactively refreshes expired access cookie via refresh_token', async () => {
  const nowMs = 1_750_000_000_000;
  const expiredJwt = makeFakeJwt(Math.floor(nowMs / 1000) - 10);
  const freshJwt = makeFakeJwt(Math.floor(nowMs / 1000) + 3600);

  let usedBearer = '';
  const outcome = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/me'),
    routeSegments: ['me'],
    cookies: {
      get: (k) => {
        if (k === ACCESS_TOKEN_COOKIE) return expiredJwt;
        if (k === REFRESH_TOKEN_COOKIE) return 'rt-valid-123';
        return undefined;
      },
    },
    deps: {
      env: TEST_ENV,
      nowMs: () => nowMs,
      fetchFn: async (input, init) => {
        const url = String(input);
        if (url.includes('/auth/v1/token?grant_type=refresh_token')) {
          return new Response(
            JSON.stringify({
              access_token: freshJwt,
              refresh_token: 'rt-rotated-456',
              token_type: 'bearer',
              expires_in: 3600,
              user: makeSupabaseUser(),
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        usedBearer = ((init?.headers ?? {}) as Record<string, string>).Authorization;
        return new Response(
          JSON.stringify({
            data: { id: '11111111-1111-4111-8111-111111111111', display_name: 'Buyer', roles: ['customer'] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      },
    },
  });

  assert.equal(outcome.status, 200);
  assert.equal(usedBearer, `Bearer ${freshJwt}`);
  assert.ok(
    outcome.setCookies.some((c) => c.name === ACCESS_TOKEN_COOKIE && c.value === freshJwt && c.httpOnly)
  );
  assert.ok(
    outcome.setCookies.some((c) => c.name === REFRESH_TOKEN_COOKIE && c.value === 'rt-rotated-456' && c.httpOnly)
  );
});

test('T022 Supabase Auth SDK Adapter: signIn, neutral signUp, password recovery/reset, and unconfirmed logout', async () => {
  const validJwt = makeFakeJwt(Math.floor(Date.now() / 1000) + 3600);

  // 1. Sai mật khẩu -> 401 AUTH_INVALID_CREDENTIALS
  const badLogin = await signInWithEmailPassword(
    { email: 'buyer@example.com', password: 'wrongpassword' },
    {
      env: TEST_ENV,
      fetchFn: async () =>
        new Response(
          JSON.stringify({ code: 'invalid_credentials', msg: 'Invalid login credentials' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        ),
    }
  );
  assert.equal(badLogin.ok, false);
  if (!badLogin.ok) {
    assert.equal(badLogin.error.status, 401);
    assert.equal(badLogin.error.code, 'AUTH_INVALID_CREDENTIALS');
  }

  // 2. Đăng ký trùng email -> phản hồi công khai trung tính (không lộ tài khoản)
  const dupRegister = await signUpWithEmailPassword(
    { email: 'existing@example.com', password: 'Password123!', displayName: 'Người Mua', emailRedirectTo: 'http://localhost:3000/dang-nhap' },
    {
      env: TEST_ENV,
      fetchFn: async (input, init) => {
        const url = new URL(String(input));
        assert.equal(url.searchParams.get('redirect_to'), 'https://fflaqgakytndxbmrhlkt.supabase.co/functions/v1/auth-confirmation');
        assert.deepEqual(JSON.parse(String(init?.body)).data, { display_name: 'Người Mua' });
        return new Response(
          JSON.stringify({ code: 'user_already_exists', msg: 'User already registered' }),
          { status: 422, headers: { 'Content-Type': 'application/json' } }
        );
      },
    }
  );
  assert.equal(dupRegister.ok, true);
  if (dupRegister.ok) {
    assert.equal(dupRegister.data.requiresEmailConfirmation, true);
    assert.equal(dupRegister.data.session, null);
  }

  // 3. Khôi phục mật khẩu với liên kết hết hạn -> AUTH_RECOVERY_INVALID
  const expiredRec = await establishRecoverySession(
    { tokenHash: 'expired-hash', type: 'recovery' },
    {
      env: TEST_ENV,
      fetchFn: async () =>
        new Response(JSON.stringify({ code: 'otp_expired', msg: 'Token has expired' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        }),
    }
  );
  assert.equal(expiredRec.ok, false);
  if (!expiredRec.ok) {
    assert.equal(expiredRec.error.code, 'AUTH_RECOVERY_INVALID');
  }

  // 4. Đặt lại mật khẩu hợp lệ -> gọi PUT /user và POST /logout?scope=local để thu hồi token khôi phục
  const calledEndpoints: string[] = [];
  const resetOk = await resetPasswordWithRecoveryToken(
    {
      recoverySession: { access_token: validJwt, refresh_token: 'rt-rec' },
      newPassword: 'NewStrongPassword123',
    },
    {
      env: TEST_ENV,
      fetchFn: async (input, init) => {
        const url = String(input);
        calledEndpoints.push(`${init?.method ?? 'GET'} ${new URL(url).pathname}`);
        if (url.endsWith('/auth/v1/user')) {
          return new Response(JSON.stringify(makeSupabaseUser()), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/auth/v1/logout')) {
          return new Response(null, { status: 204 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      },
    }
  );
  assert.equal(resetOk.ok, true);
  assert.ok(calledEndpoints.includes('PUT /auth/v1/user'));
  assert.ok(calledEndpoints.includes('POST /auth/v1/logout'));

  // 5. Yêu cầu khôi phục mật khẩu chặn URL không hợp lệ
  const malformedRedirect = await requestPasswordRecovery(
    { email: 'buyer@example.com', requestUrl: 'not-a-url' },
    { env: TEST_ENV }
  );
  assert.equal(malformedRedirect.ok, false);

  // 6. Đăng xuất khi mất mạng -> revocationConfirmed = false (AC-UC01-04)
  const offlineLogout = await revokeServerSession(validJwt, 'rt-1', {
    env: TEST_ENV,
    fetchFn: async () => {
      throw new TypeError('Network failed');
    },
  });
  assert.equal(offlineLogout.revocationConfirmed, false);
});

test('T022 Authoritative /me RBAC matrix & Open-Redirect prevention', () => {
  const guest = null;
  const customer = { id: 'u1', display_name: 'Buyer', roles: ['customer' as const] };
  const seller = { id: 'u2', display_name: 'Seller', roles: ['customer' as const, 'seller' as const] };
  const adminOnly = { id: 'u3', display_name: 'Admin', roles: ['admin' as const] };

  assert.equal(hasRequiredRole(guest, 'U'), false);
  assert.equal(hasRequiredRole(customer, 'U'), true);
  assert.equal(hasRequiredRole(customer, 'C'), true);
  assert.equal(hasRequiredRole(customer, 'S'), false);
  assert.equal(hasRequiredRole(customer, 'A'), false);

  assert.equal(hasRequiredRole(seller, 'C'), true);
  assert.equal(hasRequiredRole(seller, 'S'), true);
  assert.equal(hasRequiredRole(seller, 'A'), false);

  assert.equal(hasRequiredRole(adminOnly, 'U'), true);
  assert.equal(hasRequiredRole(adminOnly, 'C'), false);
  assert.equal(hasRequiredRole(adminOnly, 'S'), false);
  assert.equal(hasRequiredRole(adminOnly, 'A'), true);

  assert.equal(resolvePostLoginRedirect('//evil.example/steal', customer), '/');
  assert.equal(resolvePostLoginRedirect('https://evil.example', customer), '/');
  assert.equal(resolvePostLoginRedirect('/dang-xuat', customer), '/');
  assert.equal(resolvePostLoginRedirect('/don-hang', customer), '/don-hang');
  assert.equal(resolvePostLoginRedirect(null, adminOnly), '/admin');
});
