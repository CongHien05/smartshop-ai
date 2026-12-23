import assert from 'node:assert/strict';
import test from 'node:test';
import { matchApiV1Route } from '../api/routing';
import { executeApiV1Proxy } from '../api/bff-proxy';

const id = '10000000-0000-4000-8000-000000000001';
const path = '/admin/management/users/' + id + '/suspension';
const env = {
  NODE_ENV: 'test',
  NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture_value',
};

test('management routes use the private BFF surface and reject unregistered mutations', () => {
  assert.equal(matchApiV1Route('GET', '/admin/dashboard')?.surface, 'private');
  assert.equal(matchApiV1Route('POST', '/admin/categories')?.surface, 'private');
  assert.equal(matchApiV1Route('DELETE', '/admin/categories/' + id), null);
  assert.equal(matchApiV1Route('GET', '/seller/analytics')?.surface, 'private');
  assert.equal(matchApiV1Route('GET', '/admin/management/orders/' + id)?.surface, 'private');
  assert.equal(matchApiV1Route('PATCH', path)?.surface, 'private');
  assert.equal(matchApiV1Route('PATCH', '/admin/management/users/' + id + '/role'), null);
});

test('an unauthenticated request does not relay to management Edge', async () => {
  const response = await executeApiV1Proxy({
    request: new Request('http://localhost:3000/api/v1/admin/dashboard'),
    routeSegments: ['admin', 'dashboard'],
    cookies: { get: () => undefined },
    deps: {
      env,
      fetchFn: async () => { throw new Error('Anonymous management request was forwarded'); },
    },
  });
  assert.equal(response.status, 401);
  assert.equal(response.headers['Cache-Control'], 'no-store');
});
