import { readMobileApiOrigin } from '../lib/api/routing';
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createChunkedSecureStorage,
  SECURE_CHUNK_MAX_BYTES,
  type RawKeyValueBackend,
} from '../lib/api/secure-chunk-store';
import { createHttpClient } from '../lib/api/http-core';
import { createApiEndpoints } from '../lib/api/endpoints';
import {
  createMobileAuthService,
  hasMobileRole,
  LEGACY_DEMO_SESSION_KEY,
  MOBILE_AUTH_EMAIL_PATH,
  parseAuthEmailCallback,
  parseRecoveryDeepLink,
  SUPABASE_AUTH_STORAGE_KEY,
} from '../lib/auth/auth-core';

function createMemoryRawBackend() {
  const map = new Map<string, string>();
  const backend: RawKeyValueBackend = {
    async getItem(k) {
      return map.get(k) ?? null;
    },
    async setItem(k, v) {
      if (new TextEncoder().encode(v).byteLength > 2048) {
        throw new Error('SecureStore 2048-byte limit exceeded');
      }
      map.set(k, v);
    },
    async deleteItem(k) {
      map.delete(k);
    },
  };
  return { map, backend };
}

function toBase64Url(input: string): string {
  return btoa(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeFakeJwt(expEpochSec: number, sub = '22222222-2222-4222-8222-222222222222'): string {
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({ sub, exp: expEpochSec, role: 'authenticated', aud: 'authenticated' })
  );
  return `${header}.${payload}.sig`;
}

function makeSupabaseUser(id = '22222222-2222-4222-8222-222222222222', email = 'mobile@example.com') {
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

test('T003 Chunked SecureStore handles >2048-byte Vietnamese session JSON without exceeding per-item OS limit', async () => {
  const { map, backend } = createMemoryRawBackend();
  const store = createChunkedSecureStorage(backend);

  const largePayload = JSON.stringify({
    access_token: 'a'.repeat(1350),
    refresh_token: 'r'.repeat(900),
    display_name: 'Nguyễn Minh Ánh — Cửa hàng Thiết bị Thông minh Việt Nam '.repeat(12),
  });
  assert.ok(new TextEncoder().encode(largePayload).byteLength > 2048);

  await store.setItem(SUPABASE_AUTH_STORAGE_KEY, largePayload);
  for (const val of map.values()) {
    assert.ok(new TextEncoder().encode(val).byteLength <= SECURE_CHUNK_MAX_BYTES);
  }

  const roundTrip = await store.getItem(SUPABASE_AUTH_STORAGE_KEY);
  assert.equal(roundTrip, largePayload);

  await store.removeItem(SUPABASE_AUTH_STORAGE_KEY);
  assert.equal(await store.getItem(SUPABASE_AUTH_STORAGE_KEY), null);
  assert.equal(map.size, 0);
});

test('T003 Mobile HTTP client refreshes once on 401, skips auto-retry on POST /checkout, and normalizes relay errors', async () => {
  let token = 'expired-jwt';
  let refreshCalls = 0;
  let invalidated = 0;

  const client = createHttpClient({
    getBaseUrl: () => 'https://demo.supabase.co',
    getAnonKey: () => 'sb_publishable_key',
    getAccessToken: async () => token,
    refreshAccessToken: async () => {
      refreshCalls += 1;
      token = 'fresh-jwt';
      return token;
    },
    onSessionInvalidated: () => {
      invalidated += 1;
    },
    fetchFn: async (_input, init) => {
      const auth = ((init?.headers ?? {}) as Record<string, string>).Authorization;
      if (auth === 'Bearer expired-jwt') {
        // Kong relay non-standard 401 body
        return new Response(JSON.stringify({ msg: 'Invalid JWT' }), { status: 401 });
      }
      return new Response(
        JSON.stringify({
          data: { id: 'u1', display_name: 'Mobile Buyer', roles: ['customer'] },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-ok' } }
      );
    },
  });

  const api = createApiEndpoints(client);
  const meRes = await api.getMe();
  assert.equal(meRes.ok, true);
  assert.equal(refreshCalls, 1);
  assert.equal(invalidated, 0);

  // Khi refresh thất bại -> gọi onSessionInvalidated và trả 401 UNAUTHENTICATED chuẩn hóa
  let checkoutAttempts = 0;
  const failingRefreshClient = createHttpClient({
    getBaseUrl: () => 'https://demo.supabase.co',
    getAnonKey: () => 'sb_publishable_key',
    getAccessToken: async () => 'stale-jwt',
    refreshAccessToken: async () => null,
    onSessionInvalidated: () => {
      invalidated += 1;
    },
    fetchFn: async (input) => {
      if (String(input).endsWith('/checkout')) {
        checkoutAttempts += 1;
      }
      return new Response('Unauthorized', { status: 401 });
    },
  });

  const failApi = createApiEndpoints(failingRefreshClient);
  const failOrders = await failApi.getOrders({ status: 'pending', limit: 10 });
  assert.equal(failOrders.ok, false);
  if (!failOrders.ok) {
    assert.equal(failOrders.status, 401);
    assert.equal(failOrders.error.code, 'UNAUTHENTICATED');
  }
  assert.equal(invalidated, 1);

  // POST /checkout không bao giờ tự gửi lại sau 401
  const failCheckout = await failApi.confirmCheckout('11111111-1111-4111-8111-111111111111', {
    cart_item_ids: ['22222222-2222-4222-8222-222222222222'],
    address_id: '33333333-3333-4333-8333-333333333333',
    payment_method: 'demo_cod',
    quote_token: 'qt-1',
  });
  assert.equal(failCheckout.ok, false);
  assert.equal(checkoutAttempts, 1);
});

test('T003 Mobile typed endpoints cover missing methods (patchAddress, postSellerProduct, upload sessions, recommendations)', async () => {
  const calls: { method: string; url: string }[] = [];
  const client = createHttpClient({
    getBaseUrl: () => 'https://demo.supabase.co',
    getAnonKey: () => 'sb_publishable_key',
    getAccessToken: async () => 'jwt-valid',
    fetchFn: async (input, init) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url: String(input) });
      if (method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify({ data: { items: [], next_cursor: null } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  const api = createApiEndpoints(client);

  await api.getRecommendations({ limit: 4 });
  await api.patchAddress('addr-1', { recipient_name: 'Tên Mới' });
  await api.postSellerProduct({ name: 'Áo', category_id: 'cat-1', price_amount: '120000' });
  await api.createProductImageUploadSession('prod-1', { content_type: 'image/jpeg', size_bytes: 1024 });
  await api.createSellerVideoUploadSession({ content_type: 'video/mp4', size_bytes: 4096 });
  await api.deleteSellerVideo('vid-1');

  assert.deepEqual(
    calls.map((c) => `${c.method} ${new URL(c.url).pathname}${new URL(c.url).search}`),
    [
      'GET /functions/v1/api-v1-private/recommendations?limit=4',
      'PATCH /functions/v1/api-v1-private/addresses/addr-1',
      'POST /functions/v1/api-v1-private/seller/products',
      'POST /functions/v1/api-v1-private/seller/products/prod-1/image-upload-session',
      'POST /functions/v1/api-v1-private/seller/videos/upload-session',
      'DELETE /functions/v1/api-v1-private/seller/videos/vid-1',
    ]
  );
});

test('T023 Mobile Supabase Auth SDK purges demo session, integrates GET/PATCH /me, handles recovery reset & offline signOut', async () => {
  const { map, backend } = createMemoryRawBackend();
  const storage = createChunkedSecureStorage(backend);
  await storage.setItem(LEGACY_DEMO_SESSION_KEY, 'demo_active');

  const nowMs = Date.now();
  const validJwt = makeFakeJwt(Math.floor(nowMs / 1000) + 3600);
  let offlineMode = false;
  const redirects: string[] = [];
  const metro = 'exp://192.168.1.7:8081/--/';
  const confirmationUrl = metro + MOBILE_AUTH_EMAIL_PATH.confirmation;
  const recoveryUrl = metro + MOBILE_AUTH_EMAIL_PATH.recovery;

  const authService = createMobileAuthService({
    getBaseUrl: () => 'https://fflaqgakytndxbmrhlkt.supabase.co',
    getPublishableKey: () => 'sb_publishable_mobile_test',
    storage,
    nowMs: () => nowMs,
    fetchFn: async (input, init) => {
      if (offlineMode) {
        throw new TypeError('Network request failed');
      }
      const url = String(input);
      const endpoint = new URL(url);
      if (endpoint.pathname === '/auth/v1/signup' || endpoint.pathname === '/auth/v1/recover') {
        redirects.push(endpoint.searchParams.get('redirect_to') ?? '');
        return new Response(JSON.stringify(makeSupabaseUser()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/auth/v1/token?grant_type=password')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { password?: string };
        if (body.password === 'wrong') {
          return new Response(
            JSON.stringify({ code: 'invalid_credentials', msg: 'Invalid login credentials' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            access_token: validJwt,
            refresh_token: 'rt-mobile-1',
            token_type: 'bearer',
            expires_in: 3600,
            user: makeSupabaseUser(),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/auth/v1/verify')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { token_hash?: string };
        if (body.token_hash === 'expired-token') {
          return new Response(JSON.stringify({ code: 'otp_expired', msg: 'Expired' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({
            access_token: validJwt,
            refresh_token: 'rt-recovery-1',
            token_type: 'bearer',
            expires_in: 900,
            user: makeSupabaseUser(),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify(makeSupabaseUser()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/auth/v1/logout')) {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected auth fetch: ${url}`);
    },
  });

  const mockProfileApi = {
    async getMe() {
      return {
        ok: true as const,
        status: 200,
        data: { id: 'u-mob', display_name: 'Seller Mobile', roles: ['customer' as const, 'seller' as const] },
        requestId: 'req-me',
      };
    },
    async patchMe(displayName: string) {
      return {
        ok: true as const,
        status: 200,
        data: { id: 'u-mob', display_name: displayName, roles: ['customer' as const] },
        requestId: 'req-patch-me',
      };
    },
  };

  const signup = await authService.signUp({
    email: 'new@example.test',
    displayName: 'New Buyer',
    password: 'SignupPass123!',
    emailRedirectTo: confirmationUrl,
  }, mockProfileApi);
  assert.deepEqual(signup, { ok: true, requiresEmailConfirmation: true, profile: null });
  assert.equal(await authService.getAccessToken(), null);
  assert.deepEqual(await authService.requestPasswordRecovery('new@example.test', recoveryUrl), { ok: true });
  assert.deepEqual(redirects, [confirmationUrl, recoveryUrl]);

  // 1. Sai mật khẩu -> AUTH_INVALID_CREDENTIALS và tự dọn khóa demo cũ
  const badRes = await authService.signIn('mobile@example.com', 'wrong', mockProfileApi);
  assert.equal(badRes.ok, false);
  if (!badRes.ok) {
    assert.equal(badRes.error.code, 'AUTH_INVALID_CREDENTIALS');
  }
  assert.equal(map.has(LEGACY_DEMO_SESSION_KEY), false);

  // 2. Đăng nhập hợp lệ -> lưu SecureStore thật và đọc vai trò từ GET /me
  const loginRes = await authService.signIn('mobile@example.com', 'CorrectPass123', mockProfileApi);
  assert.equal(loginRes.ok, true);
  if (loginRes.ok) {
    assert.deepEqual(loginRes.profile.roles, ['customer', 'seller']);
    assert.equal(hasMobileRole(loginRes.profile, 'C'), true);
    assert.equal(hasMobileRole(loginRes.profile, 'S'), true);
  }
  assert.equal(await authService.getAccessToken(), validJwt);

  // 3. Phân tích deep link khôi phục mật khẩu (query & hash fragment) và đặt lại mật khẩu
  const parsedHashLink = parseRecoveryDeepLink(
    'mobile://auth/reset-password#access_token=at1&refresh_token=rt1&type=recovery'
  );
  assert.equal(parsedHashLink?.accessToken, 'at1');
  assert.equal(parsedHashLink?.type, 'recovery');

  const wrongPurpose = await authService.establishRecoverySession({
    tokenHash: 'signup-hash',
    type: 'signup',
  });
  assert.equal(wrongPurpose.ok, false);
  assert.equal(authService.hasActiveRecoverySession(), false);

  const expiredRec = await authService.establishRecoverySession({
    tokenHash: 'expired-token',
    type: 'recovery',
  });
  assert.equal(expiredRec.ok, false);
  if (!expiredRec.ok) {
    assert.equal(expiredRec.error.code, 'AUTH_RECOVERY_INVALID');
  }

  const validRec = await authService.establishRecoverySession({
    tokenHash: 'valid-recovery-hash',
    type: 'recovery',
  });
  assert.equal(validRec.ok, true);
  const resetDone = await authService.completePasswordReset('UpdatedPassword123!');
  assert.equal(resetDone.ok, true);
  assert.equal(authService.hasActiveRecoverySession(), false);
  assert.equal(await authService.getAccessToken(), validJwt);

  // 4. Đăng xuất khi mất mạng -> xóa phiên SecureStore cục bộ ngay và trả AUTH_REVOCATION_UNCONFIRMED
  offlineMode = true;
  const logoutRes = await authService.signOut();
  assert.equal(logoutRes.signedOut, true);
  assert.equal(logoutRes.revocationConfirmed, false);
  assert.equal(logoutRes.code, 'AUTH_REVOCATION_UNCONFIRMED');
  assert.equal(await storage.getItem(SUPABASE_AUTH_STORAGE_KEY), null);
});

test('Mobile email callbacks accept the exact Expo Go or native route for the current app', () => {
  const confirmation = 'exp://192.168.1.7:8081/--/auth/confirm-email';
  const recovery = 'exp://192.168.1.7:8081/--/auth/reset-password';
  const nativeRecovery = 'mobile://auth/reset-password';
  const fragment = '#access_token=test-access&refresh_token=test-refresh&type=recovery';
  assert.equal(parseAuthEmailCallback(confirmation + '#error=access_denied', confirmation)?.error, 'access_denied');
  assert.equal(parseAuthEmailCallback(recovery + fragment, recovery)?.type, 'recovery');
  assert.equal(parseAuthEmailCallback(recovery + '?channel=test' + fragment, recovery + '?channel=test')?.type, 'recovery');
  assert.equal(parseAuthEmailCallback(nativeRecovery + '?token_hash=test&type=recovery', nativeRecovery)?.tokenHash, 'test');
  assert.equal(parseAuthEmailCallback(confirmation + fragment, recovery), null);
  assert.equal(parseAuthEmailCallback(recovery.replace('192.168.1.7', '192.168.1.8') + fragment, recovery), null);
  assert.equal(parseAuthEmailCallback(recovery + '-other' + fragment, recovery), null);
  assert.equal(parseAuthEmailCallback('http://localhost:3000/auth/reset-password' + fragment, recovery), null);
});

test('T003 Mobile API requires HTTPS off-device and accepts only clean origins', () => {
  assert.equal(readMobileApiOrigin('http://example.test'), undefined);
  assert.equal(readMobileApiOrigin('https://user@project.supabase.co'), undefined);
  assert.equal(readMobileApiOrigin('https://project.supabase.co/path'), undefined);
  assert.equal(readMobileApiOrigin('https://project.supabase.co/?query=1'), undefined);
  assert.equal(readMobileApiOrigin('https://project.supabase.co/'), 'https://project.supabase.co');
  assert.equal(readMobileApiOrigin('http://10.0.2.2:54321'), 'http://10.0.2.2:54321');
});
