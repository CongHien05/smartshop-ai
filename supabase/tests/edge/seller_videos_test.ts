import { deepEqual, equal, match, ok, rejects } from "node:assert/strict";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import { createPrivateGateway } from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import { StorageUnavailableError } from "../../functions/_shared/storage.ts";
import { createMemoryQuotaStore } from "../../functions/_shared/video_quota.ts";
import {
  createMemoryVideoStorageAdapter,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_MS,
  verifyMp4Video,
} from "../../functions/_shared/video_storage.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";
import {
  buildSyntheticMp4,
  createMockVideoDb,
  type MockVideoRecord,
} from "./_video_test_helpers.ts";

const allowedOrigins = ["https://app.smartshop.test"];
const sellerAId = authIds.buyerA;
const buyerBId = authIds.buyerB;
const sellerBId = "10000000-0000-4000-8000-000000000003";
const sellerCNoProdId = "10000000-0000-4000-8000-000000000004";
const adminId = authIds.admin;

const shopAId = "20000000-0000-4000-8000-000000000001";
const shopBId = "20000000-0000-4000-8000-000000000003";
const shopCId = "20000000-0000-4000-8000-000000000004";
const catId = "30000000-0000-4000-8000-000000000001";

const prodA1 = "40000000-0000-4000-8000-000000000001";
const prodA2 = "40000000-0000-4000-8000-000000000002";
const prodADraft = "40000000-0000-4000-8000-000000000003";
const prodAHidden = "40000000-0000-4000-8000-000000000004";
const prodB1 = "40000000-0000-4000-8000-000000000010";

const sellerAHeaders = await signedHeaders({ sub: sellerAId });
const sellerBHeaders = await signedHeaders({ sub: sellerBId });
const sellerCHeaders = await signedHeaders({ sub: sellerCNoProdId });
const buyerBHeaders = await signedHeaders({
  sub: buyerBId,
  app_metadata: { roles: ["seller"] },
});
const adminHeaders = await signedHeaders({
  sub: adminId,
  app_metadata: { roles: ["admin"] },
});

const fastStartFixtureUrl = new URL(
  "../fixtures/real_h264_aac_faststart.mp4",
  import.meta.url,
);
const tailMoovFixtureUrl = new URL(
  "../fixtures/real_h264_aac_tailmoov.mp4",
  import.meta.url,
);

async function setupHarness(initialVideos: MockVideoRecord[] = []) {
  let clock = Date.UTC(2026, 11, 18, 12, 0, 0);
  const cursor = await createCatalogCursor(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const quoteSigner = await createQuoteSigner(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const videoStorage = createMemoryVideoStorageAdapter({ now: () => clock });
  const quota = createMemoryQuotaStore({ now: () => clock });

  const db = createMockVideoDb({
    now: () => clock,
    shops: [
      { id: shopAId, sellerId: sellerAId, sellerActive: true },
      { id: shopBId, sellerId: sellerBId, sellerActive: true },
      { id: shopCId, sellerId: sellerCNoProdId, sellerActive: true },
    ],
    products: [
      {
        id: prodA1,
        shopId: shopAId,
        categoryId: catId,
        categoryActive: true,
        name: "Áo thun xanh",
        priceAmount: "250000",
        status: "active",
        moderationHidden: false,
        inStock: true,
        images: [{ id: "50000000-0000-4000-8000-000000000001", position: 0 }],
        createdAt: "2026-12-18T09:00:00.000000Z",
      },
      {
        id: prodA2,
        shopId: shopAId,
        categoryId: catId,
        categoryActive: true,
        name: "Áo khoác kaki",
        priceAmount: "450000",
        status: "active",
        moderationHidden: false,
        inStock: true,
        images: [{ id: "50000000-0000-4000-8000-000000000002", position: 0 }],
        createdAt: "2026-12-18T09:05:00.000000Z",
      },
      {
        id: prodADraft,
        shopId: shopAId,
        categoryId: catId,
        categoryActive: true,
        name: "Sản phẩm nháp",
        priceAmount: "100000",
        status: "draft",
        moderationHidden: false,
        inStock: true,
        images: [{ id: "50000000-0000-4000-8000-000000000003", position: 0 }],
        createdAt: "2026-12-18T09:10:00.000000Z",
      },
      {
        id: prodAHidden,
        shopId: shopAId,
        categoryId: catId,
        categoryActive: true,
        name: "Sản phẩm bị ẩn",
        priceAmount: "150000",
        status: "hidden",
        moderationHidden: false,
        inStock: true,
        images: [{ id: "50000000-0000-4000-8000-000000000004", position: 0 }],
        createdAt: "2026-12-18T09:15:00.000000Z",
      },
      {
        id: prodB1,
        shopId: shopBId,
        categoryId: catId,
        categoryActive: true,
        name: "Sản phẩm shop B",
        priceAmount: "200000",
        status: "active",
        moderationHidden: false,
        inStock: true,
        images: [{ id: "50000000-0000-4000-8000-000000000010", position: 0 }],
        createdAt: "2026-12-18T09:20:00.000000Z",
      },
    ],
    videos: initialVideos,
    buyers: [buyerBId],
    admins: [adminId],
  });

  const gw = createPrivateGateway({
    pool: db.pool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    videoStorage,
    quota,
    allowedOrigins,
    now: () => clock,
  });

  async function req(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    headers?: Headers,
    body?: unknown,
  ) {
    const h = new Headers(headers);
    if (body !== undefined) h.set("Content-Type", "application/json");
    const res = await gw(
      new Request(`https://api.smartshop.test${path}`, {
        method,
        headers: h,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    equal(res.headers.get("Cache-Control"), "no-store");
    ok(res.headers.get("X-Request-Id"));
    const json = res.status === 204 ? null : await res.json();
    return { res, json };
  }

  return {
    db,
    videoStorage,
    quota,
    req,
    advanceMs(ms: number) {
      clock += ms;
    },
  };
}

// ---------------------------------------------------------------------------
// 1. Real MP4 fixtures + Phase B media hardening tests (Q1 / AC11)
// ---------------------------------------------------------------------------

Deno.test("T008 Real MP4 verifier & Phase B hardening: interleaved H.264+AAC fixtures (fast-start & tail-moov, co64), codecs, spoofed stts/tkhd, invalid stco/stsz, corrupt NAL payload, Range anomalies, memory & timeout bounds", async () => {
  const storage = createMemoryVideoStorageAdapter();

  async function checkBytes(
    bytes: Uint8Array,
    declaredSizeBytes = bytes.byteLength,
    extraOpts?: { timeoutMs?: number; maxReadBytes?: number },
  ) {
    const path =
      `videos/${shopAId}/${crypto.randomUUID()}/${declaredSizeBytes}.mp4`;
    storage.seedObject(path, bytes);
    const inspected = await storage.inspectVideoObject(path);
    ok(inspected.exists);
    return await verifyMp4Video(inspected, {
      declaredSizeBytes,
      ...extraOpts,
    });
  }

  // A. Multi-chunk interleaved H.264 (SEI+IDR+P-slices, 90kHz) + AAC-LC (44.1kHz) MP4 fixtures from disk
  const realFastStart = await Deno.readFile(fastStartFixtureUrl);
  const realTailMoov = await Deno.readFile(tailMoovFixtureUrl);
  const realRes1 = await checkBytes(realFastStart);
  equal(realRes1.valid, true);
  if (realRes1.valid) {
    equal(realRes1.durationMs, 3_000);
    equal(realRes1.videoCodec, "avc1");
    equal(realRes1.audioCodec, "mp4a");
  }
  const realRes2 = await checkBytes(realTailMoov);
  equal(realRes2.valid, true);
  if (realRes2.valid) {
    equal(realRes2.durationMs, 3_000);
  }

  // B. Valid exact 60,000 ms & co64 64-bit chunk offsets & video-only tail moov
  const valid60s = buildSyntheticMp4({
    movieDurationMs: MAX_VIDEO_DURATION_MS,
    useCo64: true,
  });
  const r1 = await checkBytes(valid60s);
  equal(r1.valid, true);
  if (r1.valid) equal(r1.durationMs, 60_000);

  const validNoAudioTail = buildSyntheticMp4({
    movieDurationMs: 12_345,
    includeAudioTrack: false,
    moovAfterMdat: true,
  });
  const r2 = await checkBytes(validNoAudioTail);
  equal(r2.valid, true);
  if (r2.valid) equal(r2.audioCodec, null);

  // C. Duration & codec rejections
  equal(
    (await checkBytes(buildSyntheticMp4({ movieDurationMs: 60_001 }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ movieDurationMs: 0 }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ videoCodec: "hvc1" }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ videoCodec: "vp09" }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ includeAvcC: false }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ corruptAvcCSpsType: true }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ width: 0 }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ audioCodec: "Opus" }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ audioObjectType: 0x6b }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ audioStreamTypeByte: 0x11 }))).valid, // streamType 0x04 visual instead of 0x05 audio
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ includeVideoTrack: false }))).valid,
    false,
  );
  equal(
    (await checkBytes(
      buildSyntheticMp4({ majorBrand: "qt  ", compatBrands: ["qt  "] }),
    )).valid,
    false,
  );

  // D. Spoofed metadata rejections (mvhd/mdhd vs stts or tkhd)
  equal(
    (await checkBytes(
      buildSyntheticMp4({ movieDurationMs: 5_000, videoDurationMs: 45_000 }),
    )).valid,
    false,
  );
  equal(
    (await checkBytes(
      buildSyntheticMp4({
        movieDurationMs: 10_000,
        corruptSttsTotalTicks: 75_000, // mvhd/mdhd claim 10s, actual stts frames total 75s!
      }),
    )).valid,
    false,
  );
  equal(
    (await checkBytes(
      buildSyntheticMp4({
        movieDurationMs: 10_000,
        corruptTkhdDurationTicks: 50_000,
      }),
    )).valid,
    false,
  );

  // E. Invalid sample offsets (stco) and sample lengths (stsz)
  equal(
    (await checkBytes(
      buildSyntheticMp4({ corruptStcoOffset: 8 }), // points inside ftyp/moov instead of mdat!
    )).valid,
    false,
  );
  equal(
    (await checkBytes(
      buildSyntheticMp4({ corruptStcoOffset: 999_999 }), // past EOF!
    )).valid,
    false,
  );
  equal(
    (await checkBytes(
      buildSyntheticMp4({ corruptStszEntrySize: 0 }), // zero-byte sample!
    )).valid,
    false,
  );
  equal(
    (await checkBytes(
      buildSyntheticMp4({ corruptStszEntrySize: 500_000 }), // sample overruns mdat & EOF!
    )).valid,
    false,
  );

  // Sprint 11A H01 reproductions: invalid description index, cross-track
  // overlap and corruption of a non-first sample.
  function boxTypeOffset(bytes: Uint8Array, label: string): number {
    const tag = new TextEncoder().encode(label);
    return bytes.findIndex((_, index) =>
      tag.every((byte, i) => bytes[index + i] === byte)
    );
  }
  const badDescription = buildSyntheticMp4();
  new DataView(badDescription.buffer).setUint32(
    boxTypeOffset(badDescription, "stsc") + 20,
    999,
  );
  equal((await checkBytes(badDescription)).valid, false);
  equal(
    (await checkBytes(
      buildSyntheticMp4({ corruptOverlapAudioVideoChunks: true }),
    )).valid,
    false,
  );
  const badSecondSample = buildSyntheticMp4({ includeAudioTrack: false });
  const payloadOffset = boxTypeOffset(badSecondSample, "mdat") + 4;
  const firstNalLength = new DataView(badSecondSample.buffer).getUint32(
    payloadOffset,
  );
  badSecondSample.fill(0xff, payloadOffset + 4 + firstNalLength);
  equal((await checkBytes(badSecondSample)).valid, false);

  // Q1 resource boundary: a padded multi-megabyte container can be inspected
  // with no more than eight requests and 2 MB read. This is structural evidence,
  // not a full decode of a long or high-bitrate MP4.
  const large = buildSyntheticMp4({ mdatSize: 3_000_000 });
  let rangeRequests = 0;
  let rangeBytes = 0;
  const largeResult = await verifyMp4Video({
    exists: true,
    sizeBytes: large.byteLength,
    readRange(start, end) {
      rangeRequests++;
      rangeBytes += end - start + 1;
      return Promise.resolve(large.slice(start, end + 1));
    },
  }, { declaredSizeBytes: large.byteLength });
  equal(largeResult.valid, true);
  ok(rangeRequests <= 8);
  ok(rangeBytes <= 2_000_000);

  // F. Truncated boxes & corrupted H.264 media payload inside mdat
  equal(
    (await checkBytes(buildSyntheticMp4({ truncateByBytes: 12 }))).valid,
    false,
  );
  equal(
    (await checkBytes(buildSyntheticMp4({ mdatSize: 0 }))).valid,
    false,
  );
  equal(
    (await checkBytes(
      buildSyntheticMp4({ corruptVideoNalForbiddenBit: true }),
    )).valid,
    false,
  );
  equal(
    (await checkBytes(
      buildSyntheticMp4({ corruptVideoNalLengthDelta: 7 }), // NAL length misaligned with sample boundary
    )).valid,
    false,
  );
  equal(
    (await checkBytes(
      buildSyntheticMp4({ corruptVideoNalNonSliceType: true }), // AUD only, no coded video slice
    )).valid,
    false,
  );

  // G. Spoofed non-MP4, size mismatch, 0 bytes
  const fakeJpeg = new Uint8Array(64);
  fakeJpeg.set([0xff, 0xd8, 0xff, 0xe0]);
  equal((await checkBytes(fakeJpeg)).valid, false);
  equal(
    (await checkBytes(realFastStart, realFastStart.byteLength - 1)).valid,
    false,
  );
  equal(
    (await checkBytes(realFastStart, realFastStart.byteLength + 1)).valid,
    false,
  );
  equal((await checkBytes(new Uint8Array(0), 100)).valid, false);

  // H. Malformed/short/ignored Range response, memory budget cap, and timeout -> StorageUnavailableError (503, NOT 422!)
  storage.setRangeMode("short");
  await rejects(
    () => checkBytes(realFastStart),
    StorageUnavailableError,
  );
  storage.setRangeMode("full_ignore_range");
  await rejects(
    () => checkBytes(realFastStart),
    StorageUnavailableError,
  );
  storage.setRangeMode("normal");

  // Memory read cap exceeded -> StorageUnavailableError
  await rejects(
    () =>
      checkBytes(realFastStart, realFastStart.byteLength, { maxReadBytes: 64 }),
    StorageUnavailableError,
  );

  // Slow Range read exceeding timeoutMs -> StorageUnavailableError
  const slowObject = {
    exists: true as const,
    sizeBytes: realFastStart.byteLength,
    readRange(start: number, endInclusive: number) {
      return new Promise<Uint8Array>((resolve) =>
        setTimeout(
          () => resolve(realFastStart.slice(start, endInclusive + 1)),
          80,
        )
      );
    },
  };
  await rejects(
    () =>
      verifyMp4Video(slowObject, {
        declaredSizeBytes: realFastStart.byteLength,
        timeoutMs: 15,
      }),
    StorageUnavailableError,
  );
});

// ---------------------------------------------------------------------------
// 2. Full Seller lifecycle: V1 upload-session -> TUS upload -> V2 finalize
//    -> V4 link & publish -> V3 list -> V5 soft delete (AC01-04, AC11-14)
// ---------------------------------------------------------------------------

Deno.test("T008 Seller V1-V5 lifecycle: upload real MP4 fixture, verify, link 2 products, publish, unpublish/republish, list pagination, and idempotent soft delete", async () => {
  const { db, videoStorage, req, advanceMs } = await setupHarness();
  const validMp4 = await Deno.readFile(fastStartFixtureUrl);

  const v1 = await req(
    "POST",
    "/seller/videos/upload-session",
    sellerAHeaders,
    {
      content_type: "video/mp4",
      size_bytes: validMp4.byteLength,
    },
  );
  equal(v1.res.status, 201);
  ok(v1.json.data.video_id);
  equal(v1.json.data.upload.transport, "tus");
  ok(v1.json.data.upload.upload_url.startsWith("https://"));
  ok(v1.json.data.upload.upload_token);
  ok(v1.json.data.upload.expires_at);
  equal(Object.hasOwn(v1.json.data, "storage_path"), false);
  const videoId = v1.json.data.video_id as string;

  const incomplete = await req("POST", "/seller/videos", sellerAHeaders, {
    video_id: videoId,
  });
  equal(incomplete.res.status, 409);
  equal(incomplete.json.error.code, "UPLOAD_INCOMPLETE");
  equal(db.videos.get(videoId)?.uploadStatus, "pending");

  deepEqual(
    videoStorage.uploadWithTusGrant(v1.json.data.upload.upload_token, validMp4),
    { ok: true },
  );
  deepEqual(
    videoStorage.uploadWithTusGrant(v1.json.data.upload.upload_token, validMp4),
    { ok: false, reason: "conflict" },
  );

  // Transient Range failure / malformed Range response during V2 -> 503 MEDIA_UNAVAILABLE (not rejected!)
  for (const mode of ["unavailable", "short", "full_ignore_range"] as const) {
    videoStorage.setRangeMode(mode);
    const transientErr = await req("POST", "/seller/videos", sellerAHeaders, {
      video_id: videoId,
    });
    equal(transientErr.res.status, 503);
    equal(transientErr.json.error.code, "MEDIA_UNAVAILABLE");
    equal(db.videos.get(videoId)?.uploadStatus, "pending");
  }
  videoStorage.setRangeMode("normal");

  const v2 = await req("POST", "/seller/videos", sellerAHeaders, {
    video_id: videoId,
  });
  equal(v2.res.status, 200);
  deepEqual(Object.keys(v2.json.data).sort(), [
    "caption",
    "duration_ms",
    "id",
    "is_public",
    "moderation_hidden",
    "product_ids",
    "upload_status",
  ]);
  equal(v2.json.data.upload_status, "ready");
  equal(v2.json.data.is_public, false);
  equal(v2.json.data.duration_ms, 3_000);
  deepEqual(v2.json.data.product_ids, []);

  advanceMs(31 * 60 * 1000);
  const v2Repeat = await req("POST", "/seller/videos", sellerAHeaders, {
    video_id: videoId,
  });
  equal(v2Repeat.res.status, 200);
  deepEqual(v2Repeat.json.data, v2.json.data);

  const pubNoProd = await req(
    "PATCH",
    `/seller/videos/${videoId}`,
    sellerAHeaders,
    {
      is_public: true,
    },
  );
  equal(pubNoProd.res.status, 409);
  equal(pubNoProd.json.error.code, "VIDEO_NOT_READY");

  for (
    const badIds of [
      [prodA1, prodB1],
      [prodA1, prodADraft],
      [prodA1, prodAHidden],
      [prodA1, prodA1],
      [prodA1, "40000000-0000-4000-8000-000000009999"],
    ]
  ) {
    const badPatch = await req(
      "PATCH",
      `/seller/videos/${videoId}`,
      sellerAHeaders,
      { caption: "Should rollback", product_ids: badIds, is_public: true },
    );
    equal(badPatch.res.status, 422);
    equal(badPatch.json.error.code, "PRODUCT_LINK_INVALID");
    equal(db.videos.get(videoId)?.caption, null);
    equal(db.videos.get(videoId)?.isPublic, false);
  }

  const v4Pub = await req(
    "PATCH",
    `/seller/videos/${videoId}`,
    sellerAHeaders,
    {
      caption: "Review 2 mẫu áo hot",
      product_ids: [prodA2, prodA1],
      is_public: true,
    },
  );
  equal(v4Pub.res.status, 200);
  equal(v4Pub.json.data.caption, "Review 2 mẫu áo hot");
  equal(v4Pub.json.data.is_public, true);
  deepEqual(v4Pub.json.data.product_ids, [prodA1, prodA2]);
  const firstPublishedAt = db.videos.get(videoId)?.publishedAt;
  ok(firstPublishedAt);

  const v4Private = await req(
    "PATCH",
    `/seller/videos/${videoId}`,
    sellerAHeaders,
    { caption: null, product_ids: [], is_public: false },
  );
  equal(v4Private.res.status, 200);
  equal(v4Private.json.data.caption, null);
  equal(v4Private.json.data.is_public, false);
  deepEqual(v4Private.json.data.product_ids, []);

  advanceMs(5 * 60 * 1000);
  const v4Repub = await req(
    "PATCH",
    `/seller/videos/${videoId}`,
    sellerAHeaders,
    { product_ids: [prodA1], is_public: true },
  );
  equal(v4Repub.res.status, 200);
  equal(db.videos.get(videoId)?.publishedAt, firstPublishedAt);

  db.videos.get(videoId)!.moderationHiddenAt = new Date().toISOString();
  db.videos.get(videoId)!.isPublic = false;
  const modBlocked = await req(
    "PATCH",
    `/seller/videos/${videoId}`,
    sellerAHeaders,
    { is_public: true },
  );
  equal(modBlocked.res.status, 409);
  equal(modBlocked.json.error.code, "VIDEO_NOT_READY");

  const v3BeforeDel = await req("GET", "/seller/videos", sellerAHeaders);
  equal(v3BeforeDel.res.status, 200);
  equal(v3BeforeDel.json.data.items.length, 1);
  equal(v3BeforeDel.json.data.items[0].moderation_hidden, true);

  const del1 = await req("DELETE", `/seller/videos/${videoId}`, sellerAHeaders);
  equal(del1.res.status, 204);
  const del2 = await req("DELETE", `/seller/videos/${videoId}`, sellerAHeaders);
  equal(del2.res.status, 204);

  const v3AfterDel = await req("GET", "/seller/videos", sellerAHeaders);
  deepEqual(v3AfterDel.json.data, { items: [], next_cursor: null });

  const patchAfterDel = await req(
    "PATCH",
    `/seller/videos/${videoId}`,
    sellerAHeaders,
    { caption: "Resurrect?" },
  );
  equal(patchAfterDel.res.status, 404);
  equal(patchAfterDel.json.error.code, "NOT_FOUND");

  const finalizeAfterDel = await req("POST", "/seller/videos", sellerAHeaders, {
    video_id: videoId,
  });
  equal(finalizeAfterDel.res.status, 404);
  equal(finalizeAfterDel.json.error.code, "NOT_FOUND");
});

// ---------------------------------------------------------------------------
// 3. Reject, expiry, boundary policy, cross-seller & role isolation (AC01, AC11-14)
// ---------------------------------------------------------------------------

Deno.test("T008 Seller V1-V5 negative cases: invalid media permanent reject, expiry 410, no active products 422, cross-seller 404, role boundaries & cursor isolation", async () => {
  const { db, videoStorage, req, advanceMs } = await setupHarness();

  const noProd = await req(
    "POST",
    "/seller/videos/upload-session",
    sellerCHeaders,
    {
      content_type: "video/mp4",
      size_bytes: 2048,
    },
  );
  equal(noProd.res.status, 422);
  equal(noProd.json.error.code, "PRODUCT_LINK_INVALID");

  const badMime = await req(
    "POST",
    "/seller/videos/upload-session",
    sellerAHeaders,
    {
      content_type: "video/quicktime",
      size_bytes: 2048,
    },
  );
  equal(badMime.res.status, 422);
  equal(badMime.json.error.code, "MEDIA_INVALID");

  const overSize = await req(
    "POST",
    "/seller/videos/upload-session",
    sellerAHeaders,
    {
      content_type: "video/mp4",
      size_bytes: MAX_VIDEO_BYTES + 1,
    },
  );
  equal(overSize.res.status, 422);
  equal(overSize.json.error.code, "MEDIA_INVALID");

  const exactMax = await req(
    "POST",
    "/seller/videos/upload-session",
    sellerAHeaders,
    {
      content_type: "video/mp4",
      size_bytes: MAX_VIDEO_BYTES,
    },
  );
  equal(exactMax.res.status, 201);

  const badCodecBytes = buildSyntheticMp4({ videoCodec: "hvc1" });
  const badSession = await req(
    "POST",
    "/seller/videos/upload-session",
    sellerAHeaders,
    { content_type: "video/mp4", size_bytes: badCodecBytes.byteLength },
  );
  equal(badSession.res.status, 201);
  const badVideoId = badSession.json.data.video_id as string;
  videoStorage.uploadWithTusGrant(
    badSession.json.data.upload.upload_token,
    badCodecBytes,
  );
  const badFin = await req("POST", "/seller/videos", sellerAHeaders, {
    video_id: badVideoId,
  });
  equal(badFin.res.status, 422);
  equal(badFin.json.error.code, "MEDIA_INVALID");
  equal(db.videos.get(badVideoId)?.uploadStatus, "rejected");

  const expSession = await req(
    "POST",
    "/seller/videos/upload-session",
    sellerAHeaders,
    { content_type: "video/mp4", size_bytes: 2048 },
  );
  equal(expSession.res.status, 201);
  const expVideoId = expSession.json.data.video_id as string;

  advanceMs(30 * 60 * 1000);

  const expFin = await req("POST", "/seller/videos", sellerAHeaders, {
    video_id: expVideoId,
  });
  equal(expFin.res.status, 410);
  equal(expFin.json.error.code, "UPLOAD_EXPIRED");

  const badFinAfterExp = await req("POST", "/seller/videos", sellerAHeaders, {
    video_id: badVideoId,
  });
  equal(badFinAfterExp.res.status, 422);
  equal(badFinAfterExp.json.error.code, "MEDIA_INVALID");

  equal(
    (await req("POST", "/seller/videos", sellerBHeaders, {
      video_id: badVideoId,
    })).res.status,
    404,
  );
  equal(
    (await req("PATCH", `/seller/videos/${badVideoId}`, sellerBHeaders, {
      caption: "Hacked",
    })).res.status,
    404,
  );
  equal(
    (await req("DELETE", `/seller/videos/${badVideoId}`, sellerBHeaders)).res
      .status,
    404,
  );

  const pageA = await req("GET", "/seller/videos?limit=1", sellerAHeaders);
  equal(pageA.res.status, 200);
  ok(pageA.json.data.next_cursor);
  const crossCursor = await req(
    "GET",
    `/seller/videos?limit=1&cursor=${
      encodeURIComponent(pageA.json.data.next_cursor)
    }`,
    sellerBHeaders,
  );
  equal(crossCursor.res.status, 400);
  equal(crossCursor.json.error.code, "VALIDATION_ERROR");

  equal((await req("GET", "/seller/videos")).res.status, 401);
  equal((await req("GET", "/seller/videos", buyerBHeaders)).res.status, 403);
  equal((await req("GET", "/seller/videos", adminHeaders)).res.status, 403);

  db.setInjectedSqlError("42501");
  const sqlErr = await req("GET", "/seller/videos", sellerAHeaders);
  equal(sqlErr.res.status, 503);
  equal(sqlErr.json.error.code, "SERVICE_UNAVAILABLE");
  match(sqlErr.json.error.message, /[À-ỹ]/);
  equal(JSON.stringify(sqlErr.json).includes("42501"), false);
  db.setInjectedSqlError(null);
});
