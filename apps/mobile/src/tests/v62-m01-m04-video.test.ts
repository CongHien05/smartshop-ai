import test from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_PRODUCTS, MOCK_VIDEOS } from '../lib/mocks/catalog';
import {
  computeOrganicWatchDeltaSec,
  getVideoProductDraftQty,
  pruneVideoProductDrafts,
  resetVideoProductDraftQty,
  resolveVideoResumeState,
  setVideoProductDraftQty,
  type VideoProductDraftMap,
  type VideoResumeContext,
} from '../lib/video/video-session-store';
import {
  allocatePlayerSlots,
  canCoordinatorPlay,
  createOpaqueSeekRequestId,
  validateSeekTarget,
} from '../lib/video/playback-coordinator';
import { createRealVideoLoader } from '../lib/video/video-feed-loader';
import { shouldFallbackToBundledDemo } from '../lib/video/diagnostics';
import { getVideoEvidenceBundle } from '../lib/evidence/evidence-repository';
import { calculateCartSummary, upsertCartItemList } from '../lib/commerce/cart-logic';
import type { CartItem, ProductCard, VideoFeedDto } from '../lib/types';
import type { ApiResult } from '../lib/api/http-core';

test('M01: VideoProductSheet independent per-product draft quantities & exact cart total', () => {
  const vid02 = MOCK_VIDEOS.find((v) => v.id === 'vid-02')!;
  assert.ok(vid02.product_ids.includes('prod-02'));
  assert.ok(vid02.product_ids.includes('prod-11'));

  const prod02 = MOCK_PRODUCTS.find((p) => p.id === 'prod-02')!; // 159.000 VND
  const prod11 = MOCK_PRODUCTS.find((p) => p.id === 'prod-11')!; // 245.000 VND

  let drafts: VideoProductDraftMap = {};
  // Increase prod-02 to 3; prod-11 must stay independently at 1
  drafts = setVideoProductDraftQty(drafts, 'vid-02', 'prod-02', 3);
  assert.equal(getVideoProductDraftQty(drafts, 'vid-02', 'prod-02'), 3);
  assert.equal(getVideoProductDraftQty(drafts, 'vid-02', 'prod-11'), 1);

  // Start from empty cart
  let cart: CartItem[] = [];
  let seq = 0;
  const nextId = () => `ci-m01-${++seq}`;

  // Add prod-11 (qty 1) first -> prod-02 draft must remain 3!
  const qty11 = getVideoProductDraftQty(drafts, 'vid-02', 'prod-11');
  const add11 = upsertCartItemList(cart, prod11, qty11, nextId);
  assert.equal(add11.added, true);
  assert.equal(add11.addedQty, 1);
  cart = add11.items;
  drafts = resetVideoProductDraftQty(drafts, 'vid-02', 'prod-11');
  assert.equal(getVideoProductDraftQty(drafts, 'vid-02', 'prod-02'), 3);

  // Add prod-02 (qty 3) -> badge = 4, total = 3*159000 + 245000 = 722000, prod-02 resets to 1
  const qty02 = getVideoProductDraftQty(drafts, 'vid-02', 'prod-02');
  const add02 = upsertCartItemList(cart, prod02, qty02, nextId);
  assert.equal(add02.added, true);
  assert.equal(add02.addedQty, 3);
  cart = add02.items;
  drafts = resetVideoProductDraftQty(drafts, 'vid-02', 'prod-02');

  const summary = calculateCartSummary(cart, null);
  assert.equal(summary.totalQuantity, 4);
  assert.equal(summary.totalAmountVnd, 3 * 159000 + 245000);
  assert.equal(summary.totalAmountVnd, 722000);
  assert.equal(getVideoProductDraftQty(drafts, 'vid-02', 'prod-02'), 1);
  assert.equal(getVideoProductDraftQty(drafts, 'vid-02', 'prod-11'), 1);

  // Prune stale draft if Seller removes prod-11 from vid-02
  drafts = setVideoProductDraftQty(drafts, 'vid-02', 'prod-11', 5);
  drafts = pruneVideoProductDrafts(drafts, 'vid-02', ['prod-02']);
  assert.equal(getVideoProductDraftQty(drafts, 'vid-02', 'prod-11'), 1);
});

test('M02: Video resume state separated from deep-link seek, t=0/repeat seek, scrub does not count as organic watch', () => {
  const resumeMap: Record<string, VideoResumeContext> = {
    'vid-02': {
      videoId: 'vid-02',
      mediaVersion: 'v1',
      positionSec: 2,
      userPaused: true,
      muted: false,
      selectedProductId: 'prod-02',
      updatedAtMs: 1000,
    },
  };

  // Returning without route deep-link restores vid-02 paused at 00:02
  const resumed = resolveVideoResumeState({
    validVideoIds: ['vid-01', 'vid-02', 'vid-03'],
    lastActiveVideoId: 'vid-02',
    resumeMap,
  });
  assert.equal(resumed.targetVideoId, 'vid-02');
  assert.equal(resumed.resumeContext?.positionSec, 2);
  assert.equal(resumed.resumeContext?.userPaused, true);
  assert.equal(resumed.resumeContext?.muted, false);
  assert.equal(resumed.hiddenVideoNotice, null);

  // If previously watched video was hidden/removed, gracefully fallback with notice
  const removedFallback = resolveVideoResumeState({
    validVideoIds: ['vid-01', 'vid-03'],
    lastActiveVideoId: 'vid-02',
    resumeMap,
  });
  assert.equal(removedFallback.targetVideoId, 'vid-01');
  assert.ok(removedFallback.hiddenVideoNotice && removedFallback.hiddenVideoNotice.length > 0);

  // t=0 and repeated identical timestamp produce valid unique seek requests
  const seekZero = validateSeekTarget({ seconds: 0, durationSec: 12, kind: 'restart_zero' });
  assert.equal(seekZero.ok, true);
  assert.equal(seekZero.clampedSec, 0);
  const req1 = createOpaqueSeekRequestId(1);
  const req2 = createOpaqueSeekRequestId(2);
  assert.notEqual(req1, req2);

  // Organic watch time ignores scrub jumps (>2.5s) and active scrubbing
  assert.equal(computeOrganicWatchDeltaSec(1.0, 9.5, false), 0);
  assert.equal(computeOrganicWatchDeltaSec(1.0, 2.0, true), 0);
  assert.equal(computeOrganicWatchDeltaSec(1.0, 1.5, false), 0.5);
});

test('M03: 20 rapid vertical swipes maintain <=2 allocated players and single active playback gate', () => {
  const videoIds = ['vid-01', 'vid-02', 'vid-03', 'vid-04', 'vid-05', 'vid-06'];

  for (let step = 0; step < 20; step += 1) {
    const activeId = videoIds[step % videoIds.length];
    const slots = allocatePlayerSlots({
      videoIds,
      activeVideoId: activeId,
      activeReadyForPreload: step % 2 === 0,
      isScreenFocused: true,
      appStateActive: true,
    });
    assert.ok(slots.allocatedVideoIds.length <= 2, `Step ${step} allocated > 2 slots`);
    assert.equal(slots.activeVideoId, activeId);

    // Strictly 1 item may play at a time
    const playingCount = slots.allocatedVideoIds.filter((id) =>
      canCoordinatorPlay({
        isActiveLease: id === slots.activeVideoId,
        isScreenFocused: true,
        appStateActive: true,
        anyModalOpen: false,
        userPaused: false,
        isScrubbing: false,
        state: 'ready',
      })
    ).length;
    assert.equal(playingCount, 1);
  }

  // Backgrounding, tab blur, modal open, or scrubbing pauses playback immediately
  assert.equal(
    canCoordinatorPlay({
      isActiveLease: true,
      isScreenFocused: false,
      appStateActive: true,
      anyModalOpen: false,
      userPaused: false,
      isScrubbing: false,
      state: 'playing',
    }),
    false
  );
  assert.equal(
    canCoordinatorPlay({
      isActiveLease: true,
      isScreenFocused: true,
      appStateActive: false,
      anyModalOpen: false,
      userPaused: false,
      isScrubbing: false,
      state: 'playing',
    }),
    false
  );
  assert.equal(
    canCoordinatorPlay({
      isActiveLease: true,
      isScreenFocused: true,
      appStateActive: true,
      anyModalOpen: true,
      userPaused: false,
      isScrubbing: false,
      state: 'playing',
    }),
    false
  );
});

test('M04: Real API video loader decouples feed/playback/products, drops stale swipe, caps expiry refresh at 1, no Demo fallback', async () => {
  const feedItems: VideoFeedDto[] = [
    {
      id: 'real-v1',
      caption: 'Clip 1',
      duration_ms: 12000,
      published_at: '2026-12-20T00:00:00Z',
      shop_id: 'shop-real-1',
    },
    {
      id: 'real-v2',
      caption: 'Clip 2',
      duration_ms: 15000,
      published_at: '2026-12-20T00:01:00Z',
      shop_id: 'shop-real-2',
    },
  ];

  let resolveV1Playback!: (v: ApiResult<{ url: string; expires_at: string }>) => void;
  let v2PlaybackCalls = 0;

  const loader = createRealVideoLoader({
    getVideoFeed: async () => ({
      ok: true,
      status: 200,
      data: { items: feedItems, next_cursor: null },
      requestId: 'req-feed',
      retryAfterSec: null,
    }),
    getVideoPlayback: async (videoId: string) => {
      if (videoId === 'real-v1') {
        return new Promise((resolve) => {
          resolveV1Playback = resolve;
        });
      }
      if (videoId === 'real-v2') {
        v2PlaybackCalls += 1;
        return {
          ok: true,
          status: 200,
          data: {
            url: `https://cdn.example.com/signed-${v2PlaybackCalls}.mp4`,
            expires_at: new Date(Date.now() + 60_000).toISOString(),
          },
          requestId: 'req-v2',
          retryAfterSec: null,
        };
      }
      return {
        ok: false,
        status: 404,
        error: { code: 'NOT_FOUND', message: 'Video đã bị gỡ' },
        retryAfterSec: null,
      };
    },
    getVideoProducts: async (videoId: string): Promise<ApiResult<{ items: ProductCard[]; next_cursor: string | null }>> => {
      if (videoId === 'real-v2') {
        // Products fail while playback succeeds — must NOT block playback!
        return {
          ok: false,
          status: 503,
          error: { code: 'SERVICE_UNAVAILABLE', message: 'Catalog bận' },
          retryAfterSec: null,
        };
      }
      return {
        ok: true,
        status: 200,
        data: { items: [], next_cursor: null },
        requestId: 'req-prod-ok',
        retryAfterSec: null,
      };
    },
  });

  const feedRes = await loader.loadFeedPage();
  assert.equal(feedRes.ok, true);
  assert.equal(feedRes.items.length, 2);

  // Start loading v1 (slow), then invalidate (swipe/account switch) -> v1 must be dropped as stale
  const genBeforeSwipe = loader.getCurrentGeneration();
  const v1Promise = loader.resolvePlaybackUrl({ videoId: 'real-v1', expectedGeneration: genBeforeSwipe });
  loader.invalidateSession();
  const v2Playback = await loader.resolvePlaybackUrl({ videoId: 'real-v2' });
  const v2Products = await loader.resolveProducts({ videoId: 'real-v2' });
  resolveV1Playback({
    ok: true,
    status: 200,
    data: {
      url: 'https://cdn.example.com/stale-v1.mp4',
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    },
    requestId: 'req-v1',
    retryAfterSec: null,
  });
  const v1Result = await v1Promise;

  assert.equal(v1Result.stale, true);
  assert.equal(v2Playback.stale, false);
  assert.equal(v2Playback.ok, true);
  assert.equal(v2Products.ok, false); // Products failure does not break playback!

  // Expiry auto-refresh allowed ONCE, second consecutive forceRefresh stops loop & requires manual Retry
  const refresh1 = await loader.resolvePlaybackUrl({ videoId: 'real-v2', forceRefresh: true });
  assert.equal(refresh1.ok, true);
  const refresh2 = await loader.resolvePlaybackUrl({ videoId: 'real-v2', forceRefresh: true });
  assert.equal(refresh2.ok, false);
  assert.equal(refresh2.errorCode, 'PLAYBACK_REFRESH_LIMIT');

  // Removed 404 video stops cleanly without fallback
  const removedRes = await loader.resolvePlaybackUrl({ videoId: 'real-v-deleted' });
  assert.equal(removedRes.isRemoved, true);
  assert.equal(removedRes.ok, false);

  // Real video (isDemoPlaceholder: false) must NEVER fall back to bundled Demo video
  assert.equal(
    shouldFallbackToBundledDemo({
      isDemoPlaceholder: false,
      alreadyUsingFallback: false,
      hasBundledFallback: true,
    }),
    false
  );

  // Bundled fallback clip strips original product claims so no fake evidence is attached
  const fallbackBundle = getVideoEvidenceBundle({
    video: MOCK_VIDEOS[0],
    usingFallback: true,
  });
  assert.equal(fallbackBundle.isFallbackActive, true);
  assert.equal(fallbackBundle.claims.length, 0);
});
