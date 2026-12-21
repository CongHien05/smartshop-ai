import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_PINS_PER_VIDEO,
  addPinnedMomentRecord,
  applyVideoLikeToggle,
  buildPulseLikedKey,
  buildPulsePinsKey,
  clampPinTimestamp,
  filterPinsForMediaSource,
  formatPulseClock,
  parseStoredLikedVideos,
  parseStoredPinnedMoments,
  removePinnedMomentById,
  restorePinnedMoment,
} from '../lib/pulse/pulse-store';
import { DEMO_MEDIA_MANIFEST } from '../lib/video/media-manifest';
import { getVideoEvidenceBundle } from '../lib/evidence/evidence-repository';

const MOBILE_ROOT = fs.existsSync(path.resolve('package.json'))
  ? path.resolve('.')
  : path.resolve('apps', 'mobile');

test('V7.3-M01: All 6 clean 3D Pulse demo media assets exist in apps/mobile/assets/pulse', () => {
  const expectedFiles = [
    'anc-night.mp4',
    'anc-night.webp',
    'gt5-sunrise.mp4',
    'gt5-sunrise.webp',
    'mini-creek.mp4',
    'mini-creek.webp',
  ];
  for (const name of expectedFiles) {
    const filePath = path.join(MOBILE_ROOT, 'assets', 'pulse', name);
    assert.ok(fs.existsSync(filePath), `Missing Pulse asset: ${name}`);
    assert.ok(fs.readFileSync(filePath).toString().length > 1000, `Asset unexpectedly small: ${name}`);
  }
});

test('V7.3-M02: Pulse clips are strictly registered as technical_fixture (NEVER TrustLens visual proof)', () => {
  const pulseIds = ['pulse-anc-night-v1', 'pulse-gt5-sunrise-v1', 'pulse-mini-creek-v1'];
  for (const vid of pulseIds) {
    const entry = DEMO_MEDIA_MANIFEST[vid];
    assert.ok(entry, `Missing media manifest entry for ${vid}`);
    assert.equal(entry.mediaKind, 'technical_fixture');
    assert.equal(entry.aspectRatio, '9:16');
    assert.equal(entry.actualDurationMs, 8000);
    assert.equal(entry.resolution, '720x1280');

    const evidence = getVideoEvidenceBundle({
      video: {
        id: vid,
        caption: 'Pulse Demo 3D',
        duration_ms: entry.actualDurationMs,
        published_at: '2026-12-20T09:00:00Z',
        shop_id: 'shop-01',
        playback_url: `pulse-local://${vid}`,
        product_ids: entry.productIds,
        is_demo_placeholder: true,
        source_id: entry.sourceId,
        media_version: entry.mediaVersion,
        media_kind: entry.mediaKind,
      },
      usingFallback: false,
    });
    assert.equal(evidence.isTechnicalFixture, true);
    assert.equal(evidence.supportedVisualCount, 0);
  }
});

test('V7.3-M03: Double-tap forceLike keeps video liked; explicit toggle unlikes', () => {
  const step1 = applyVideoLikeToggle([], 'pulse-anc-night-v1', true);
  assert.equal(step1.liked, true);
  assert.deepEqual(step1.likedIds, ['pulse-anc-night-v1']);

  // Second double-tap MUST keep it liked (never toggle off!)
  const step2 = applyVideoLikeToggle(step1.likedIds, 'pulse-anc-night-v1', true);
  assert.equal(step2.liked, true);
  assert.deepEqual(step2.likedIds, ['pulse-anc-night-v1']);

  // Explicit Heart button toggle unlikes cleanly
  const step3 = applyVideoLikeToggle(step2.likedIds, 'pulse-anc-night-v1', false);
  assert.equal(step3.liked, false);
  assert.deepEqual(step3.likedIds, []);
});

test('V7.3-M04: Multi-pin supports t=0s and t=4.2s, keys by (videoId, sourceId, mediaVersion), removes & restores (Undo)', () => {
  const p0 = addPinnedMomentRecord([], {
    videoId: 'pulse-anc-night-v1',
    sourceId: 'src-pulse-anc-night-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    productId: 'prod-01',
    hook: 'Bật nhạc. Tắt phố.',
    timestampSec: 0,
    durationSec: 8,
  });
  assert.equal(p0.created.timestampSec, 0);
  assert.equal(formatPulseClock(p0.created.timestampSec), '00:00');

  const p4 = addPinnedMomentRecord(p0.pins, {
    videoId: 'pulse-anc-night-v1',
    sourceId: 'src-pulse-anc-night-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    productId: 'prod-01',
    hook: 'Bật nhạc. Tắt phố.',
    timestampSec: 4.2,
    durationSec: 8,
  });
  assert.equal(p4.pins.length, 2);
  assert.equal(formatPulseClock(p4.created.timestampSec), '00:04');

  // Pin matching exact mediaVersion returns both sorted chronologically
  const matched = filterPinsForMediaSource(
    p4.pins,
    'pulse-anc-night-v1',
    'src-pulse-anc-night-v1',
    'v1-pulse-demo-3d'
  );
  assert.deepEqual(
    matched.map((m) => m.timestampSec),
    [0, 4.2]
  );

  // Different mediaVersion MUST NOT receive stale pins!
  const staleCheck = filterPinsForMediaSource(
    p4.pins,
    'pulse-anc-night-v1',
    'src-pulse-anc-night-v1',
    'v2-different-source'
  );
  assert.equal(staleCheck.length, 0);

  // Remove + Undo
  const removed = removePinnedMomentById(p4.pins, p4.created.id);
  assert.equal(removed.pins.length, 1);
  assert.ok(removed.removed);
  const restored = restorePinnedMoment(removed.pins, removed.removed!);
  assert.equal(restored.length, 2);
});

test('V7.3-M05: Pin caps per video, clamps near duration end, and scopes storage keys by (mode, userScope)', () => {
  let pins = addPinnedMomentRecord([], {
    videoId: 'pulse-gt5-sunrise-v1',
    sourceId: 'src-pulse-gt5-sunrise-v1',
    mediaVersion: 'v1-pulse-demo-3d',
    productId: 'prod-03',
    hook: 'Đón nhịp ban mai.',
    timestampSec: 0,
    durationSec: 8,
  }).pins;

  for (let sec = 1; sec <= MAX_PINS_PER_VIDEO + 2; sec += 1) {
    pins = addPinnedMomentRecord(pins, {
      videoId: 'pulse-gt5-sunrise-v1',
      sourceId: 'src-pulse-gt5-sunrise-v1',
      mediaVersion: 'v1-pulse-demo-3d',
      productId: 'prod-03',
      hook: 'Đón nhịp ban mai.',
      timestampSec: sec,
      durationSec: 8,
    }).pins;
  }
  assert.equal(pins.length, MAX_PINS_PER_VIDEO);
  assert.equal(clampPinTimestamp(99, 8), 8);

  // Corrupt JSON degrades safely without crashing
  assert.deepEqual(parseStoredLikedVideos('{bad json'), []);
  assert.deepEqual(parseStoredPinnedMoments('not-an-array'), []);

  // Scoped storage keys isolate Demo vs Real and Guest vs Account
  assert.notEqual(buildPulseLikedKey('demo', 'guest'), buildPulseLikedKey('real', 'guest'));
  assert.notEqual(buildPulsePinsKey('demo', 'guest'), buildPulsePinsKey('demo', 'user-01'));
});

test('V7.3-M06: Pulse media registry never injects Demo clips into Real mode & preserves existing Video guardrails', () => {
  const pulseMediaSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'src', 'lib', 'pulse', 'pulse-media.ts'),
    'utf8'
  );
  assert.ok(pulseMediaSrc.includes('if (!isDemoMode) return baseVideos;'));
  assert.ok(pulseMediaSrc.includes("media_kind: 'technical_fixture'"));
  assert.ok(pulseMediaSrc.includes('isEvidence: false'));
  assert.ok(!pulseMediaSrc.includes('SmartShop-Pulse.mp4'));
  assert.ok(!pulseMediaSrc.includes('SmartShop-Pulse.html'));
});
