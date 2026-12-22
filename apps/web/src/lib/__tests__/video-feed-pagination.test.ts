import test from 'node:test';
import assert from 'node:assert/strict';
import { readPublishedVideos } from '../api/video-feed-server';

test('Web reads older detail links and returns the complete feed without duplicate cards', async (context) => {
  const key = 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY';
  const url = 'NEXT_PUBLIC_SUPABASE_URL';
  const previous = { [key]: process.env[key], [url]: process.env[url] };
  process.env[key] = 'sb_publishable_fixture';
  process.env[url] = 'https://abcdefghijklmnopqrst.supabase.co';
  context.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const calls: (string | null)[] = [];
  let repeatCursor = false;
  context.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const request = new URL(String(input));
    assert.equal(request.pathname, '/functions/v1/api-v1-public/videos/feed');
    assert.equal(request.searchParams.get('limit'), '50');
    const cursor = request.searchParams.get('cursor');
    calls.push(cursor);
    if (cursor) assert.equal(cursor, 'page+2=/');
    const items = cursor
      ? Array.from({ length: 7 }, (_, i) => ({ id: String(50 + i) }))
      : Array.from({ length: 50 }, (_, i) => ({ id: String(1 + i) }));
    return Response.json({ data: { items, next_cursor: !cursor || repeatCursor ? 'page+2=/' : null } });
  });

  assert.equal((await readPublishedVideos('12')).length, 50);
  const older = await readPublishedVideos('56');
  assert.equal(older.find(video => video.id === '56')?.id, '56');
  const feed = await readPublishedVideos();
  assert.deepEqual(feed.map(video => video.id), Array.from({ length: 56 }, (_, i) => String(i + 1)));
  assert.deepEqual(calls, [null, null, 'page+2=/', null, 'page+2=/']);

  repeatCursor = true;
  calls.length = 0;
  await assert.rejects(readPublishedVideos(), /Không thể tiếp tục/);
  assert.deepEqual(calls, [null, 'page+2=/']);
});
