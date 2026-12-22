import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiEndpoints, type PageData } from '../lib/api/endpoints';
import type { ApiResult } from '../lib/api/http-core';
import type { VideoCard } from '../lib/types';
import { createVideoFeedPager } from '../lib/video/feed-pagination';

type FeedResult = ApiResult<PageData<VideoCard>>;

function page(numbers: number[], cursor: string | null = null): FeedResult {
  return {
    ok: true,
    status: 200,
    requestId: null,
    data: {
      items: numbers.map(number => ({
        id: String(number), shop_id: 'demo-shop', caption: `Clip ${number}`,
        duration_ms: 9000, published_at: '2026-12-22', playback_url: '', product_ids: [],
      })),
      next_cursor: cursor,
    },
  };
}

test('Mobile appends all 56 videos through the feed endpoint and coalesces end events', async () => {
  const sequence = (first: number, count: number) => Array.from({ length: count }, (_, i) => first + i);
  const pages = [
    page(sequence(1, 20), 'page+2=/'),
    page([20, ...sequence(21, 20)], 'page-3'),
    page(sequence(41, 16)),
  ];
  const requested: (string | null)[] = [];
  const api = createApiEndpoints(async <T>(path: string) => {
    const url = new URL(path, 'https://demo.test');
    assert.equal(url.pathname, '/videos/feed');
    const pageIndex = requested.length;
    requested.push(url.searchParams.get('cursor'));
    return pages[pageIndex] as ApiResult<T>;
  });
  const feed = createVideoFeedPager(api.getVideoFeed);
  await Promise.all([feed.refresh(), feed.refresh()]);
  assert.equal(feed.getSnapshot().items.length, 20);
  await Promise.all([feed.loadMore(), feed.loadMore(), feed.loadMore()]);
  assert.equal(feed.getSnapshot().items[39]?.id, '40');
  await feed.loadMore();
  await feed.loadMore();
  assert.deepEqual(requested, [null, 'page+2=/', 'page-3']);
  assert.deepEqual(feed.getSnapshot().items.map(video => video.id), sequence(1, 56).map(String));
  assert.equal(feed.getSnapshot().items[55]?.media_kind, 'backend_signed');
  assert.equal(feed.getSnapshot().nextCursor, null);
});

test('Mobile skips duplicate-only pages and stops when the API repeats a cursor', async () => {
  const calls: (string | undefined)[] = [];
  const feed = createVideoFeedPager(async cursor => {
    calls.push(cursor);
    if (!cursor) return page([1], 'second');
    if (cursor === 'second') return page([1, 1], 'third');
    return page([1, 2, 2], 'second');
  });
  await feed.refresh();
  await feed.loadMore();
  await feed.loadMore();
  assert.deepEqual(calls, [undefined, 'second', 'third']);
  assert.deepEqual(feed.getSnapshot().items.map(item => item.id), ['1', '2']);
});

test('Mobile preserves the list after an error and only retries on request', async () => {
  const calls: (string | undefined)[] = [];
  const feed = createVideoFeedPager(async cursor => {
    calls.push(cursor);
    if (!cursor) return page([1], 'second');
    if (calls.length === 2) return {
      ok: false, status: 503, retryAfterSec: null,
      error: { code: 'SERVICE_UNAVAILABLE', message: 'Try again', request_id: 'test' },
    };
    return page([2]);
  });
  await feed.refresh();
  await feed.loadMore();
  assert.equal(feed.getSnapshot().error, 'Try again');
  assert.deepEqual(feed.getSnapshot().items.map(item => item.id), ['1']);
  await feed.loadMore();
  assert.deepEqual(calls, [undefined, 'second']);
  await Promise.all([feed.retry(), feed.retry()]);
  assert.deepEqual(calls, [undefined, 'second', 'second']);
  assert.equal(feed.getSnapshot().items[1]?.id, '2');
});

test('Mobile ignores a pending older page when a catalogue refresh replaces it', async () => {
  let release!: (result: FeedResult) => void;
  const slowPage = new Promise<FeedResult>(resolve => { release = resolve; });
  let firstPages = 0;
  const feed = createVideoFeedPager(async cursor => {
    if (cursor) return slowPage;
    return ++firstPages === 1 ? page([1], 'old') : page([3], 'new');
  });
  await feed.refresh();
  const append = feed.loadMore();
  await Promise.resolve();
  await feed.refresh();
  release(page([2]));
  await append;
  assert.deepEqual(feed.getSnapshot().items.map(item => item.id), ['3']);
  assert.equal(feed.getSnapshot().nextCursor, 'new');
});
