import test from 'node:test';
import assert from 'node:assert/strict';

import { createHttpClient } from '../lib/api/http-core';
import { createApiEndpoints } from '../lib/api/endpoints';

test('Mobile API client rejects protected routes with 401 UNAUTHENTICATED when token missing', async () => {
  const req = createHttpClient({
    getBaseUrl: () => 'https://demo.supabase.co',
    getAnonKey: () => 'anon-pub-key',
    getAccessToken: async () => null,
    fetchFn: async () => {
      throw new Error('fetch must not be called without token on private route');
    },
  });
  const api = createApiEndpoints(req);
  const res = await api.getOrders();
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 401);
    assert.equal(res.error.code, 'UNAUTHENTICATED');
  }
});

test('Public endpoints use api-v1-public without Authorization header', async () => {
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};

  const req = createHttpClient({
    getBaseUrl: () => 'https://demo.supabase.co',
    getAnonKey: () => 'anon-pub-key',
    getAccessToken: async () => null,
    fetchFn: async (input, init) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      return new Response(
        JSON.stringify({ data: { url: 'https://cdn.example/signed.mp4', expires_at: '2026-12-02T20:15:00Z' } }),
        { status: 200, headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-123' } }
      );
    },
  });

  const api = createApiEndpoints(req);
  const res = await api.getVideoPlayback('vid-01');
  assert.equal(capturedUrl, 'https://demo.supabase.co/functions/v1/api-v1-public/videos/vid-01/playback');
  assert.equal(capturedHeaders.apikey, 'anon-pub-key');
  assert.equal(capturedHeaders.Authorization, undefined);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.requestId, 'req-123');
    assert.equal(res.data.url, 'https://cdn.example/signed.mp4');
  }
});

test('confirmCheckout preserves Idempotency-Key and surfaces 202 Retry-After state', async () => {
  let capturedHeaders: Record<string, string> = {};
  const req = createHttpClient({
    getBaseUrl: () => 'https://demo.supabase.co',
    getAnonKey: () => 'anon-pub-key',
    getAccessToken: async () => 'jwt-user-token',
    fetchFn: async (_input, init) => {
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      return new Response(
        JSON.stringify({ data: { state: 'processing' } }),
        { status: 202, headers: { 'Content-Type': 'application/json', 'Retry-After': '2' } }
      );
    },
  });

  const api = createApiEndpoints(req);
  const res = await api.confirmCheckout('idemp-uuid-999', {
    cart_item_ids: ['ci-01'],
    address_id: 'addr-01',
    payment_method: 'demo_cod',
    quote_token: 'qt-abc',
  });

  assert.equal(capturedHeaders['Idempotency-Key'], 'idemp-uuid-999');
  assert.equal(capturedHeaders.Authorization, 'Bearer jwt-user-token');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.status, 202);
    assert.equal(res.data.state, 'processing');
  }
});
