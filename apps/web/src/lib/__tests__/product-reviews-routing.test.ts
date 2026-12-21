import test from 'node:test';
import assert from 'node:assert/strict';
import { matchApiV1Route } from '../api/routing';
import { executeApiV1Proxy } from '../api/bff-proxy';

const productId = '40000000-0000-4000-8000-000000000010';
const productReviews = `/products/${productId}/reviews`;
const segments = ['products', productId, 'reviews'];
const env = {
  NODE_ENV: 'test',
  NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture_value',
  SMARTSHOP_ALLOWED_ORIGINS: 'http://localhost:3000',
};

test('review allowlist separates public reads from buyer and admin writes', () => {
  assert.equal(matchApiV1Route('GET', productReviews)?.surface, 'public');
  assert.equal(matchApiV1Route('POST', productReviews)?.surface, 'private');
  assert.equal(matchApiV1Route('GET', '/admin/reviews')?.surface, 'private');
  assert.equal(matchApiV1Route('PATCH', `/admin/reviews/${productId}/visibility`)?.surface, 'private');
  assert.equal(matchApiV1Route('DELETE', productReviews), null);
  assert.equal(matchApiV1Route('PATCH', productReviews), null);
});

test('guest review pagination is forwarded without credentials and without caching', async () => {
  const cursor = 'payload.signature';
  const result = await executeApiV1Proxy({
    request: new Request(`http://localhost:3000/api/v1${productReviews}?limit=1&cursor=${cursor}`, {
      headers: { authorization: 'Bearer untrusted-browser-value' },
    }),
    routeSegments: segments,
    cookies: { get: () => undefined },
    deps: {
      env,
      fetchFn: async (url, init) => {
        const upstream = new URL(String(url));
        assert.equal(upstream.pathname, '/functions/v1/api-v1-public' + productReviews);
        assert.equal(upstream.searchParams.get('cursor'), cursor);
        assert.equal(new Headers(init?.headers).has('authorization'), false);
        assert.equal(init?.cache, 'no-store');
        return new Response(JSON.stringify({ data: { items: [], next_cursor: null } }), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      },
    },
  });
  assert.equal(result.status, 200);
});

test('BFF requires CSRF for review creation and moderation', async () => {
  for (const [method, parts] of [
    ['POST', segments],
    ['PATCH', ['admin', 'reviews', productId, 'visibility']],
  ] as const) {
    const result = await executeApiV1Proxy({
      request: new Request('http://localhost:3000/api/v1/' + parts.join('/'), {
        method,
        headers: { Origin: 'http://localhost:3000' },
      }),
      routeSegments: parts,
      cookies: { get: () => undefined },
      deps: { env, fetchFn: async () => { throw new Error('No upstream call without CSRF'); } },
    });
    assert.equal(result.status, 403);
  }
});
