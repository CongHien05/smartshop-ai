import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MOCK_SELLER_VIDEOS, MOCK_VIDEO_CARDS, mockApi } from '../mocks';
import {
  WEB_PULSE_DEMO_CLIPS,
  addWebPinnedMoment,
  buildWebPulseFeed,
  buildWebPulseLikesKey,
  buildWebPulsePinsKey,
  filterWebPinsForSource,
  formatPulseClock,
  parseStoredWebLikes,
  parseStoredWebPins,
  toggleWebVideoLike,
} from '../pulse/pulse-media';

const WEB_ROOT = fs.existsSync(path.resolve('next.config.ts'))
  ? path.resolve('.')
  : path.resolve('apps', 'web');

test('Web V7.3-W01: All 6 clean 3D Pulse media assets exist in apps/web/public/demo-pulse', () => {
  const expectedFiles = [
    'anc-night.mp4',
    'anc-night.webp',
    'gt5-sunrise.mp4',
    'gt5-sunrise.webp',
    'mini-creek.mp4',
    'mini-creek.webp',
  ];
  for (const name of expectedFiles) {
    const filePath = path.join(WEB_ROOT, 'public', 'demo-pulse', name);
    assert.ok(fs.existsSync(filePath), `Missing Web Pulse asset: ${name}`);
    assert.ok(fs.statSync(filePath).size > 10_000, `Asset unexpectedly small: ${name}`);
  }
});

test('Web V7.3-W02: buildWebPulseFeed places 3 Pulse clips first in Demo, hides vid-06 (is_public=false), and never leaks Demo into Real mode', () => {
  const hiddenIds = MOCK_SELLER_VIDEOS.filter(
    (v) => !v.is_public || v.moderation_hidden
  ).map((v) => v.id);
  assert.ok(hiddenIds.includes('vid-06'));

  const demoFeed = buildWebPulseFeed({
    baseVideos: MOCK_VIDEO_CARDS,
    hiddenVideoIds: hiddenIds,
    isDemoMode: true,
  });
  assert.equal(demoFeed[0].id, 'pulse-anc-night-v1');
  assert.equal(demoFeed[1].id, 'pulse-gt5-sunrise-v1');
  assert.equal(demoFeed[2].id, 'pulse-mini-creek-v1');
  assert.equal(demoFeed.some((v) => v.id === 'vid-06'), false);

  // Real Mode MUST NOT contain any Demo Pulse clip!
  const realFeed = buildWebPulseFeed({
    baseVideos: MOCK_VIDEO_CARDS,
    hiddenVideoIds: hiddenIds,
    isDemoMode: false,
  });
  assert.equal(
    realFeed.some((v) => v.id.startsWith('pulse-')),
    false
  );
  assert.equal(realFeed.some((v) => v.id === 'vid-06'), false);
});

test('Web V7.3-W03: mockApi playback & linked products resolve cleanly for all 3 Pulse clips and never claim visual evidence', async () => {
  for (const clip of WEB_PULSE_DEMO_CLIPS) {
    assert.equal(clip.isEvidence, false);
    assert.ok(clip.trustDisclaimer.includes('không phải bằng chứng'));

    const pb = await mockApi.getVideoPlayback(clip.id);
    assert.ok('data' in pb);
    assert.equal(pb.data.url, clip.videoUrl);

    const prods = await mockApi.getVideoProducts(clip.id);
    assert.ok('data' in prods);
    assert.equal(prods.data.items.length, 1);
    assert.equal(prods.data.items[0].id, clip.productId);
  }
});

test('Web V7.3-W04: Double-tap forceLike vs explicit unlike, multi-pin at 0s & 4s, source-version keying & scope isolation', () => {
  const liked1 = toggleWebVideoLike([], 'pulse-anc-night-v1', true);
  assert.equal(liked1.liked, true);
  const liked2 = toggleWebVideoLike(liked1.likedIds, 'pulse-anc-night-v1', true);
  assert.equal(liked2.liked, true);
  assert.equal(liked2.likedIds.length, 1);
  const unliked = toggleWebVideoLike(liked2.likedIds, 'pulse-anc-night-v1', false);
  assert.equal(unliked.liked, false);
  assert.equal(unliked.likedIds.length, 0);

  const p0 = addWebPinnedMoment([], {
    videoId: 'pulse-mini-creek-v1',
    sourceId: 'src-pulse-mini-creek-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    productId: 'prod-09',
    hook: 'Ra ngoài. Mở nhạc.',
    timestampSec: 0,
    durationSec: 8,
  });
  const p4 = addWebPinnedMoment(p0.pins, {
    videoId: 'pulse-mini-creek-v1',
    sourceId: 'src-pulse-mini-creek-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    productId: 'prod-09',
    hook: 'Ra ngoài. Mở nhạc.',
    timestampSec: 4.1,
    durationSec: 8,
  });

  const matching = filterWebPinsForSource(
    p4.pins,
    'pulse-mini-creek-v1',
    'src-pulse-mini-creek-v1',
    'v1-pulse-demo-3d'
  );
  assert.equal(matching.length, 2);
  assert.equal(formatPulseClock(matching[0].timestampSec), '00:00');
  assert.equal(formatPulseClock(matching[1].timestampSec), '00:04');

  // Different mediaVersion isolates stale timestamps
  assert.equal(
    filterWebPinsForSource(p4.pins, 'pulse-mini-creek-v1', 'src-pulse-mini-creek-v1', 'v2-new').length,
    0
  );

  // Scoped keys & corrupt JSON resilience
  assert.notEqual(buildWebPulseLikesKey('demo', 'guest'), buildWebPulseLikesKey('real', 'guest'));
  assert.notEqual(buildWebPulsePinsKey('demo', 'guest'), buildWebPulsePinsKey('demo', 'user-01'));
  assert.deepEqual(parseStoredWebLikes('corrupt'), []);
  assert.deepEqual(parseStoredWebPins('{bad'), []);
});
