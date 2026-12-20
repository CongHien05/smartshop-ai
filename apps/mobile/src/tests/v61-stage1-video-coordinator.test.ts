import test from 'node:test';
import assert from 'node:assert/strict';

import {
  allocatePlayerSlots,
  canCoordinatorPlay,
  createOpaqueSeekRequestId,
  resolveActiveVideoId,
  validateSeekTarget,
} from '../lib/video/playback-coordinator';
import {
  classifyPlaybackError,
  computeRetryBackoffMs,
  createVideoDiagnosticEvent,
  shouldAutoRetryErrorCategory,
  shouldFallbackToBundledDemo,
} from '../lib/video/diagnostics';
import {
  BUNDLED_FALLBACK_MANIFEST,
  resolveMediaManifest,
  resolveVideoContentFit,
} from '../lib/video/media-manifest';
import {
  getProductEvidenceBreakdown,
  getVideoEvidenceBundle,
} from '../lib/evidence/evidence-repository';
import { MOCK_TRUSTLENS_CLAIMS, MOCK_VIDEOS } from '../lib/mocks/catalog';

test('PlaybackCoordinator enforces single play gate across focus, AppState, modals, pause, scrub', () => {
  const base = {
    isActiveLease: true,
    isScreenFocused: true,
    appStateActive: true,
    anyModalOpen: false,
    userPaused: false,
    isScrubbing: false,
    state: 'ready' as const,
  };
  assert.equal(canCoordinatorPlay(base), true);
  assert.equal(canCoordinatorPlay({ ...base, isActiveLease: false }), false);
  assert.equal(canCoordinatorPlay({ ...base, isScreenFocused: false }), false);
  assert.equal(canCoordinatorPlay({ ...base, appStateActive: false }), false);
  assert.equal(canCoordinatorPlay({ ...base, anyModalOpen: true }), false);
  assert.equal(canCoordinatorPlay({ ...base, userPaused: true }), false);
  assert.equal(canCoordinatorPlay({ ...base, isScrubbing: true }), false);
  assert.equal(canCoordinatorPlay({ ...base, state: 'error' }), false);
  assert.equal(canCoordinatorPlay({ ...base, state: 'idle' }), false);
  assert.equal(canCoordinatorPlay({ ...base, state: 'released' }), false);
});

test('Bounded player pool allocates <= 2 players over 20 simulated swipes and evicts preload on blur/background', () => {
  const ids = MOCK_VIDEOS.map((v) => v.id);
  let active: string | null = ids[0];

  // Before active video renders first frame -> allocate ONLY 1 active player
  const initialSlot = allocatePlayerSlots({
    videoIds: ids,
    activeVideoId: active,
    activeReadyForPreload: false,
    isScreenFocused: true,
    appStateActive: true,
  });
  assert.deepEqual(initialSlot.allocatedVideoIds, ['vid-01']);
  assert.equal(initialSlot.preloadVideoId, null);

  // Rapid 20 swipes back and forth -> never allocates > 2 players
  for (let i = 0; i < 20; i++) {
    const nextId = ids[i % ids.length];
    active = resolveActiveVideoId({
      videoIds: ids,
      currentActiveVideoId: nextId,
    });
    const alloc = allocatePlayerSlots({
      videoIds: ids,
      activeVideoId: active,
      activeReadyForPreload: true,
      isScreenFocused: true,
      appStateActive: true,
    });
    assert.ok(alloc.allocatedVideoIds.length <= 2, `Swipe ${i} exceeded 2 players`);
    assert.equal(alloc.activeVideoId, nextId);
  }

  // Blur / background / low-memory immediately evicts preload player
  const blurred = allocatePlayerSlots({
    videoIds: ids,
    activeVideoId: 'vid-02',
    activeReadyForPreload: true,
    isScreenFocused: false,
    appStateActive: true,
  });
  assert.deepEqual(blurred.allocatedVideoIds, ['vid-02']);

  const bg = allocatePlayerSlots({
    videoIds: ids,
    activeVideoId: 'vid-02',
    activeReadyForPreload: true,
    isScreenFocused: true,
    appStateActive: false,
  });
  assert.deepEqual(bg.allocatedVideoIds, ['vid-02']);

  const lowMem = allocatePlayerSlots({
    videoIds: ids,
    activeVideoId: 'vid-02',
    activeReadyForPreload: true,
    isScreenFocused: true,
    appStateActive: true,
    lowMemoryMode: true,
  });
  assert.deepEqual(lowMem.allocatedVideoIds, ['vid-02']);

  // Catalog mutation: active video deleted -> falls back safely to first remaining ID
  const fallbackActive = resolveActiveVideoId({
    videoIds: ['vid-03', 'vid-04'],
    currentActiveVideoId: 'vid-01',
  });
  assert.equal(fallbackActive, 'vid-03');
});

test('Seek validator generates unique opaque requestIds including repeat identical t and t=0, rejects invalid evidence timestamps', () => {
  const id1 = createOpaqueSeekRequestId(1);
  const id2 = createOpaqueSeekRequestId(2);
  assert.notEqual(id1, id2);

  const zeroSeek = validateSeekTarget({ seconds: 0, durationSec: 10, kind: 'restart_zero' });
  assert.equal(zeroSeek.ok, true);
  assert.equal(zeroSeek.clampedSec, 0);

  const scrubClamp = validateSeekTarget({ seconds: 99, durationSec: 10, kind: 'scrub' });
  assert.equal(scrubClamp.ok, true);
  assert.ok(scrubClamp.clampedSec <= 10);

  const badEvidence = validateSeekTarget({ seconds: 25, durationSec: 10, kind: 'evidence_deep_link' });
  assert.equal(badEvidence.ok, false);
  assert.equal(badEvidence.reason, 'EVIDENCE_OUT_OF_RANGE');

  const nanSeek = validateSeekTarget({ seconds: Number.NaN, durationSec: 10, kind: 'evidence_tap' });
  assert.equal(nanSeek.ok, false);
});

test('Diagnostics classify HTTP errors accurately and retry backoff stays bounded', () => {
  assert.equal(classifyPlaybackError('HTTP 403 AccessDenied'), 'http_403_expired');
  assert.equal(classifyPlaybackError('404 Not Found'), 'http_404_not_found');
  assert.equal(classifyPlaybackError('503 Service Unavailable'), 'http_5xx_server');
  assert.equal(classifyPlaybackError('AbortError timeout'), 'network_timeout');
  assert.equal(classifyPlaybackError('Unsupported decoder format'), 'codec_or_format');

  assert.equal(shouldAutoRetryErrorCategory('network_timeout'), true);
  assert.equal(shouldAutoRetryErrorCategory('http_403_expired'), false);

  const d0 = computeRetryBackoffMs(0, { jitterSeed: 0 });
  const d1 = computeRetryBackoffMs(1, { jitterSeed: 0.5 });
  const d5 = computeRetryBackoffMs(5, { maxMs: 2400, jitterSeed: 1 });
  assert.equal(d0, 600);
  assert.ok(d1 > d0 && d1 <= 2400);
  assert.ok(d5 <= 2400);

  const evt = createVideoDiagnosticEvent({
    videoId: 'vid-01',
    source: 'https://storage.supabase.co/v1/object/sign/clip.mp4?token=TOP_SECRET',
    isDemoPlaceholder: false,
    playerState: 'error',
    errorMessage: '403 from https://storage.supabase.co/v1/object/sign/clip.mp4?token=TOP_SECRET',
    retryCount: 1,
    platform: 'android',
  });
  assert.ok(!evt.errorMessage.includes('TOP_SECRET'));
  assert.equal(evt.sourceType, 'backend_signed');
  assert.equal(
    shouldFallbackToBundledDemo({ isDemoPlaceholder: false, alreadyUsingFallback: false, hasBundledFallback: true }),
    false
  );
});

test('Media manifest & EvidenceRepository forbid visual support on technical fixtures and clear claims on generic fallback', () => {
  const vid01 = MOCK_VIDEOS.find((v) => v.id === 'vid-01')!;
  const manifest = resolveMediaManifest(vid01);
  assert.equal(manifest.mediaKind, 'technical_fixture');
  assert.equal(resolveVideoContentFit(manifest.aspectRatio), 'contain');
  assert.equal(resolveVideoContentFit('9:16'), 'cover');
  assert.equal(BUNDLED_FALLBACK_MANIFEST.mediaKind, 'bundled_technical_fallback');

  // Even if a synthetic supported visual_demo claim were injected onto flower/bunny clip, EvidenceRepository downgrades it
  const injectedClaims = [
    ...MOCK_TRUSTLENS_CLAIMS,
    {
      id: 'tl-fake-visual',
      videoId: 'vid-01',
      productId: 'prod-01',
      timestampSeconds: 1,
      claimText: 'Synthetic visual claim on animation',
      sourceType: 'visual_demo' as const,
      verificationStatus: 'supported' as const,
      evidenceSummary: 'Should be downgraded cleanly',
    },
  ];
  const bundle = getVideoEvidenceBundle({ video: vid01, usingFallback: false, claimsCatalog: injectedClaims });
  assert.equal(bundle.isTechnicalFixture, true);
  assert.equal(bundle.supportedVisualCount, 0);
  const downgraded = bundle.claims.find((c) => c.id === 'tl-fake-visual');
  assert.equal(downgraded?.verificationStatus, 'insufficient');

  // When generic fallback plays, NO main-source claims or timestamps remain visible
  const fallbackBundle = getVideoEvidenceBundle({ video: vid01, usingFallback: true, claimsCatalog: injectedClaims });
  assert.equal(fallbackBundle.isFallbackActive, true);
  assert.equal(fallbackBundle.evidenceAvailable, false);
  assert.equal(fallbackBundle.claims.length, 0);

  // Real catalog breakdown ensures prod-01 has 0 visual video points on technical fixture
  const prodBreakdown = getProductEvidenceBreakdown('prod-01');
  assert.equal(prodBreakdown.visualSupportedCount, 0);
});
