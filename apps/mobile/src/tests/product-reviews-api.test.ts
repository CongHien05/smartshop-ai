import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiEndpoints } from '../lib/api/endpoints';
import { createHttpClient } from '../lib/api/http-core';

test('Mobile reviews use public cursor reads and authenticated buyer writes', async () => {
  const seen: { url: URL; method: string | undefined; auth: string | null; body: unknown }[] = [];
  const request = createHttpClient({
    getBaseUrl: () => 'https://demo.supabase.co',
    getAnonKey: () => 'sb_publishable_fixture_value',
    getAccessToken: async () => 'fixture-access',
    fetchFn: async (input, init) => {
      seen.push({
        url: new URL(String(input)),
        method: init?.method,
        auth: new Headers(init?.headers).get('authorization'),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      if (init?.method === 'POST') {
        return Response.json({ error: { code: 'REVIEW_ALREADY_EXISTS', message: 'Bạn đã đánh giá sản phẩm này.' } }, { status: 409 });
      }
      return Response.json({ data: { items: [], next_cursor: null, summary: { count: 0, average_rating: null } } });
    },
  });
  const api = createApiEndpoints(request);
  const read = await api.getProductReviews('item', 'payload.signature');
  const body = { order_id: 'order', stars: 5, body: 'Purchased item' };
  const write = await api.createProductReview('item', body);
  assert.equal(read.ok, true);
  assert.equal(seen[0].url.pathname, '/functions/v1/api-v1-public/products/item/reviews');
  assert.equal(seen[0].url.searchParams.get('cursor'), 'payload.signature');
  assert.equal(seen[0].auth, null);
  assert.equal(seen[1].url.pathname, '/functions/v1/api-v1-private/products/item/reviews');
  assert.equal(seen[1].auth, 'Bearer fixture-access');
  assert.deepEqual(seen[1].body, body);
  assert.equal(write.ok, false);
  if (!write.ok) assert.equal(write.error.code, 'REVIEW_ALREADY_EXISTS');
});
