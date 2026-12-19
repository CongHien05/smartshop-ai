import { deepEqual, equal, ok } from "node:assert/strict";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  createPublicGateway,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import { createMemoryQuotaStore } from "../../functions/_shared/video_quota.ts";
import { createMemoryVideoStorageAdapter } from "../../functions/_shared/video_storage.ts";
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
const shopAId = "20000000-0000-4000-8000-000000000001";
const catId = "30000000-0000-4000-8000-000000000001";
const prod1 = "40000000-0000-4000-8000-000000000001";
const prod2 = "40000000-0000-4000-8000-000000000002";
const prod3OutOfStock = "40000000-0000-4000-8000-000000000003";
const img1 = "50000000-0000-4000-8000-000000000001";
const img2 = "50000000-0000-4000-8000-000000000002";
const img3 = "50000000-0000-4000-8000-000000000003";

const vid1 = "60000000-0000-4000-8000-000000000001";
const vid2 = "60000000-0000-4000-8000-000000000002";
const vid3 = "60000000-0000-4000-8000-000000000003";
const vidPrivate = "60000000-0000-4000-8000-000000000004";
const vidModHidden = "60000000-0000-4000-8000-000000000005";

const sellerAHeaders = await signedHeaders({ sub: sellerAId });

async function setupPublicHarness() {
  let clock = Date.UTC(2026, 11, 18, 12, 0, 0);
  const cursor = await createCatalogCursor(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const videoStorage = createMemoryVideoStorageAdapter({ now: () => clock });
  const mp4Bytes = buildSyntheticMp4({ movieDurationMs: 22_000 });

  const path1 = `videos/${shopAId}/${vid1}/${mp4Bytes.byteLength}.mp4`;
  const path2 = `videos/${shopAId}/${vid2}/${mp4Bytes.byteLength}.mp4`;
  const path3 = `videos/${shopAId}/${vid3}/${mp4Bytes.byteLength}.mp4`;
  const pathPriv = `videos/${shopAId}/${vidPrivate}/${mp4Bytes.byteLength}.mp4`;
  const pathMod =
    `videos/${shopAId}/${vidModHidden}/${mp4Bytes.byteLength}.mp4`;
  for (const p of [path1, path2, path3, pathPriv, pathMod]) {
    videoStorage.seedObject(p, mp4Bytes);
  }

  const tiedPublishedAt = "2026-12-18T11:00:00.123456Z";
  const initialVideos: MockVideoRecord[] = [
    {
      id: vid1,
      shopId: shopAId,
      storagePath: path1,
      uploadStatus: "ready",
      uploadExpiresAt: "2026-12-18T11:30:00Z",
      sizeBytes: mp4Bytes.byteLength,
      durationMs: 22_000,
      contentType: "video/mp4",
      caption: "Video 1",
      isPublic: true,
      publishedAt: tiedPublishedAt,
      moderationHiddenAt: null,
      deletedAt: null,
      createdAt: "2026-12-18T10:00:00Z",
      productIds: [prod1, prod2, prod3OutOfStock],
    },
    {
      id: vid2,
      shopId: shopAId,
      storagePath: path2,
      uploadStatus: "ready",
      uploadExpiresAt: "2026-12-18T11:30:00Z",
      sizeBytes: mp4Bytes.byteLength,
      durationMs: 22_000,
      contentType: "video/mp4",
      caption: "Video 2 (tied timestamp)",
      isPublic: true,
      publishedAt: tiedPublishedAt,
      moderationHiddenAt: null,
      deletedAt: null,
      createdAt: "2026-12-18T10:05:00Z",
      productIds: [prod1],
    },
    {
      id: vid3,
      shopId: shopAId,
      storagePath: path3,
      uploadStatus: "ready",
      uploadExpiresAt: "2026-12-18T11:30:00Z",
      sizeBytes: mp4Bytes.byteLength,
      durationMs: 22_000,
      contentType: "video/mp4",
      caption: "Video 3 (older)",
      isPublic: true,
      publishedAt: "2026-12-18T10:30:00.000000Z",
      moderationHiddenAt: null,
      deletedAt: null,
      createdAt: "2026-12-18T10:10:00Z",
      productIds: [prod2],
    },
    {
      id: vidPrivate,
      shopId: shopAId,
      storagePath: pathPriv,
      uploadStatus: "ready",
      uploadExpiresAt: "2026-12-18T11:30:00Z",
      sizeBytes: mp4Bytes.byteLength,
      durationMs: 22_000,
      contentType: "video/mp4",
      caption: "Private draft",
      isPublic: false,
      publishedAt: null,
      moderationHiddenAt: null,
      deletedAt: null,
      createdAt: "2026-12-18T10:15:00Z",
      productIds: [prod1],
    },
    {
      id: vidModHidden,
      shopId: shopAId,
      storagePath: pathMod,
      uploadStatus: "ready",
      uploadExpiresAt: "2026-12-18T11:30:00Z",
      sizeBytes: mp4Bytes.byteLength,
      durationMs: 22_000,
      contentType: "video/mp4",
      caption: "Moderated",
      isPublic: true,
      publishedAt: "2026-12-18T11:10:00Z",
      moderationHiddenAt: "2026-12-18T11:15:00Z",
      deletedAt: null,
      createdAt: "2026-12-18T10:20:00Z",
      productIds: [prod1],
    },
  ];

  const db = createMockVideoDb({
    now: () => clock,
    shops: [{ id: shopAId, sellerId: sellerAId, sellerActive: true }],
    products: [
      {
        id: prod1,
        shopId: shopAId,
        categoryId: catId,
        categoryActive: true,
        name: "Áo thun xanh",
        priceAmount: "250000",
        status: "active",
        moderationHidden: false,
        inStock: true,
        images: [
          { id: img2, position: 1 },
          { id: img1, position: 0 },
        ],
        createdAt: "2026-12-18T09:00:00.000000Z",
      },
      {
        id: prod2,
        shopId: shopAId,
        categoryId: catId,
        categoryActive: true,
        name: "Quần tây",
        priceAmount: "400000",
        status: "active",
        moderationHidden: false,
        inStock: true,
        images: [{ id: img2, position: 0 }],
        createdAt: "2026-12-18T09:05:00.000000Z",
      },
      {
        id: prod3OutOfStock,
        shopId: shopAId,
        categoryId: catId,
        categoryActive: true,
        name: "Mũ hết hàng",
        priceAmount: "90000",
        status: "active",
        moderationHidden: false,
        inStock: false,
        images: [{ id: img3, position: 0 }],
        createdAt: "2026-12-18T09:10:00.000000Z",
      },
    ],
    videos: initialVideos,
  });

  const publicGw = createPublicGateway({
    pool: db.pool,
    cursor,
    videoStorage,
    signImage: (productId, imageId) =>
      Promise.resolve(
        `https://storage.smartshop.test/signed/${productId}/${imageId}`,
      ),
    allowedOrigins,
  });

  async function get(path: string) {
    const res = await publicGw(
      new Request(`https://api.smartshop.test${path}`, { method: "GET" }),
    );
    equal(res.headers.get("Cache-Control"), "no-store");
    ok(res.headers.get("X-Request-Id"));
    return { res, json: await res.json() };
  }

  return {
    db,
    videoStorage,
    mp4Bytes,
    publicGw,
    get,
    advanceMs(ms: number) {
      clock += ms;
    },
  };
}

// ---------------------------------------------------------------------------
// 1. V6 Feed pagination, exact VideoCard schema & visibility filter (AC05, AC14)
// ---------------------------------------------------------------------------

Deno.test("T014 Public V6 feed: excludes private/moderated videos, paginates tied timestamps stably without duplicates, and rejects bad limit/cursor", async () => {
  const { get } = await setupPublicHarness();

  const seen: string[] = [];
  let nextCursor: string | null = null;
  let pages = 0;

  do {
    const url = nextCursor
      ? `/videos/feed?limit=1&cursor=${encodeURIComponent(nextCursor)}`
      : "/videos/feed?limit=1";
    const { res, json } = await get(url);
    equal(res.status, 200);
    for (const item of json.data.items) {
      // Exact 5 VideoCard fields — no playback url, no storage_path!
      deepEqual(Object.keys(item).sort(), [
        "caption",
        "duration_ms",
        "id",
        "published_at",
        "shop_id",
      ]);
      seen.push(item.id);
    }
    nextCursor = json.data.next_cursor;
    pages++;
  } while (nextCursor !== null && pages < 10);

  // Order: published_at DESC, id DESC -> vid2, vid1 (tied timestamp), vid3
  deepEqual(seen, [vid2, vid1, vid3]);

  // Validation errors: limit=0, limit=51, forged cursor
  equal((await get("/videos/feed?limit=0")).res.status, 400);
  equal((await get("/videos/feed?limit=51")).res.status, 400);
  equal((await get("/videos/feed?cursor=forged.cursor")).res.status, 400);
});

// ---------------------------------------------------------------------------
// 2. V7 Playback: signed URL 300s TTL, byte-range seek, re-check race & hide (AC05, AC07, AC12)
// ---------------------------------------------------------------------------

Deno.test("T014 Public V7 playback: returns 300s signed URL supporting Range seek, refreshes after expiry, blocks mid-flight hide race & rejects private/moderated/deleted videos", async () => {
  const { db, videoStorage, mp4Bytes, get, advanceMs } =
    await setupPublicHarness();

  // Valid public video -> 200 { url, expires_at }
  const pb = await get(`/videos/${vid1}/playback`);
  equal(pb.res.status, 200);
  deepEqual(Object.keys(pb.json.data).sort(), ["expires_at", "url"]);
  ok(pb.json.data.url.startsWith("https://"));

  // Byte-range seek (206 Partial Content) works on signed playback URL
  const rangeRead = videoStorage.readSignedPlayback(pb.json.data.url, {
    start: 0,
    endInclusive: 15,
  });
  equal(rangeRead.ok, true);
  if (rangeRead.ok) {
    equal(rangeRead.status, 206);
    deepEqual(rangeRead.bytes, mp4Bytes.slice(0, 16));
  }

  // Signed URL expires after 300s; Guest can request a fresh playback URL while still public
  advanceMs(301 * 1000);
  deepEqual(videoStorage.readSignedPlayback(pb.json.data.url), {
    ok: false,
    reason: "expired",
  });
  const refreshed = await get(`/videos/${vid1}/playback`);
  equal(refreshed.res.status, 200);
  equal(videoStorage.readSignedPlayback(refreshed.json.data.url).ok, true);

  // Private & moderation-hidden videos return 404 NOT_FOUND (no existence leak)
  equal((await get(`/videos/${vidPrivate}/playback`)).res.status, 404);
  equal((await get(`/videos/${vidModHidden}/playback`)).res.status, 404);

  // AC12 race: if video is hidden between initial path check and final re-check,
  // V7 MUST return 404 NOT_FOUND and NOT return the newly signed URL!
  db.setOnResolvePlaybackPathHook((videoId, callCount) => {
    if (videoId === vid2 && callCount === 2) {
      db.videos.get(vid2)!.isPublic = false;
    }
  });
  const raceRes = await get(`/videos/${vid2}/playback`);
  equal(raceRes.res.status, 404);
  equal(raceRes.json.error.code, "NOT_FOUND");
  db.setOnResolvePlaybackPathHook(null);

  // Storage outage maps to 503 MEDIA_UNAVAILABLE
  videoStorage.setUnavailable(true);
  const outage = await get(`/videos/${vid1}/playback`);
  equal(outage.res.status, 503);
  equal(outage.json.error.code, "MEDIA_UNAVAILABLE");
  videoStorage.setUnavailable(false);
});

// ---------------------------------------------------------------------------
// 3. V8 Linked products: ProductCard projection, Q6 empty 200, cross-video cursor (AC06-07, AC14)
// ---------------------------------------------------------------------------

Deno.test("T014 Public V8 products: resolves thumbnail_url from position 0, keeps out-of-stock, returns 200 empty when all products hidden (Q6), and rejects cross-video cursor", async () => {
  const { db, get } = await setupPublicHarness();

  // Page 1 (limit=2): prod3OutOfStock (in_stock=false), prod2
  const p1 = await get(`/videos/${vid1}/products?limit=2`);
  equal(p1.res.status, 200);
  equal(p1.json.data.items.length, 2);
  ok(p1.json.data.next_cursor);
  for (const card of p1.json.data.items) {
    deepEqual(Object.keys(card).sort(), [
      "category_id",
      "id",
      "in_stock",
      "name",
      "price_amount",
      "shop_id",
      "thumbnail_url",
    ]);
  }
  equal(p1.json.data.items[0].id, prod3OutOfStock);
  equal(p1.json.data.items[0].in_stock, false);

  // Cross-video cursor rejected (AC14)
  const crossVid = await get(
    `/videos/${vid3}/products?limit=2&cursor=${
      encodeURIComponent(p1.json.data.next_cursor)
    }`,
  );
  equal(crossVid.res.status, 400);
  equal(crossVid.json.error.code, "VALIDATION_ERROR");

  // Page 2: prod1 with thumbnail from position 0 (img1, not img2!)
  const p2 = await get(
    `/videos/${vid1}/products?limit=2&cursor=${
      encodeURIComponent(p1.json.data.next_cursor)
    }`,
  );
  equal(p2.res.status, 200);
  equal(p2.json.data.items.length, 1);
  equal(p2.json.data.items[0].id, prod1);
  equal(
    p2.json.data.items[0].thumbnail_url,
    `https://storage.smartshop.test/signed/${prod1}/${img1}`,
  );
  equal(p2.json.data.next_cursor, null);

  // Q6 / AC06: Hide ALL linked products on vid3 -> V7 playback STILL 200, V8 returns 200 []!
  db.products.get(prod2)!.status = "hidden";
  const pbStillOk = await get(`/videos/${vid3}/playback`);
  equal(pbStillOk.res.status, 200);
  const v8Empty = await get(`/videos/${vid3}/products`);
  equal(v8Empty.res.status, 200);
  deepEqual(v8Empty.json.data, { items: [], next_cursor: null });

  // Private / moderation-hidden video -> 404 NOT_FOUND on V8
  equal((await get(`/videos/${vidPrivate}/products`)).res.status, 404);
  equal((await get(`/videos/${vidModHidden}/products`)).res.status, 404);
});

// ---------------------------------------------------------------------------
// 4. Local HTTP End-to-End Test via real Deno.serve (127.0.0.1)
// ---------------------------------------------------------------------------

const canBindLoopback =
  Deno.permissions.querySync({ name: "net", host: "127.0.0.1" }).state ===
    "granted";

Deno.test({
  name:
    "T022 Local HTTP E2E (mock DB): Seller upload -> finalize -> link & publish -> Guest feed/playback/products -> Seller soft delete",
  ignore: !canBindLoopback,
  async fn() {
    const clock = Date.UTC(2026, 11, 18, 14, 0, 0);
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
      shops: [{ id: shopAId, sellerId: sellerAId, sellerActive: true }],
      products: [
        {
          id: prod1,
          shopId: shopAId,
          categoryId: catId,
          categoryActive: true,
          name: "Áo thun xanh",
          priceAmount: "250000",
          status: "active",
          moderationHidden: false,
          inStock: true,
          images: [{ id: img1, position: 0 }],
          createdAt: "2026-12-18T09:00:00.000000Z",
        },
      ],
    });

    const privateHandler = createPrivateGateway({
      pool: db.pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      videoStorage,
      quota,
      allowedOrigins,
      basePath: "/api-v1-private",
      now: () => clock,
    });
    const publicHandler = createPublicGateway({
      pool: db.pool,
      cursor,
      videoStorage,
      signImage: (productId, imageId) =>
        Promise.resolve(
          `https://storage.smartshop.test/signed/${productId}/${imageId}`,
        ),
      allowedOrigins,
      basePath: "/api-v1-public",
    });

    const privateServer = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      privateHandler,
    );
    const publicServer = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      publicHandler,
    );

    try {
      const privBase =
        `http://127.0.0.1:${privateServer.addr.port}/api-v1-private`;
      const pubBase =
        `http://127.0.0.1:${publicServer.addr.port}/api-v1-public`;
      const authHeader = sellerAHeaders.get("Authorization")!;
      const mp4 = buildSyntheticMp4({ movieDurationMs: 9_500 });

      // 1. V1 open upload session over HTTP
      const v1Res = await fetch(`${privBase}/seller/videos/upload-session`, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content_type: "video/mp4",
          size_bytes: mp4.byteLength,
        }),
      });
      equal(v1Res.status, 201);
      const v1Json = await v1Res.json();
      const videoId = v1Json.data.video_id as string;

      // 2. Upload MP4 bytes to private Storage using TUS token
      deepEqual(
        videoStorage.uploadWithTusGrant(v1Json.data.upload.upload_token, mp4),
        { ok: true },
      );

      // 3. V2 finalize over HTTP
      const v2Res = await fetch(`${privBase}/seller/videos`, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ video_id: videoId }),
      });
      equal(v2Res.status, 200);
      const v2Json = await v2Res.json();
      equal(v2Json.data.upload_status, "ready");
      equal(v2Json.data.duration_ms, 9_500);

      // 4. V4 link product & publish over HTTP
      const v4Res = await fetch(`${privBase}/seller/videos/${videoId}`, {
        method: "PATCH",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          caption: "Live HTTP E2E video",
          product_ids: [prod1],
          is_public: true,
        }),
      });
      equal(v4Res.status, 200);

      // 5. V6 Guest feed over HTTP
      const feedRes = await fetch(`${pubBase}/videos/feed`);
      equal(feedRes.status, 200);
      const feedJson = await feedRes.json();
      equal(feedJson.data.items.length, 1);
      equal(feedJson.data.items[0].id, videoId);

      // 6. V7 Guest playback over HTTP
      const playRes = await fetch(`${pubBase}/videos/${videoId}/playback`);
      equal(playRes.status, 200);
      const playJson = await playRes.json();
      ok(playJson.data.url.startsWith("https://"));

      // 7. V8 Guest linked products over HTTP
      const prodRes = await fetch(`${pubBase}/videos/${videoId}/products`);
      equal(prodRes.status, 200);
      const prodJson = await prodRes.json();
      equal(prodJson.data.items.length, 1);
      equal(prodJson.data.items[0].id, prod1);

      // 8. V5 Seller soft delete over HTTP -> immediately removed from V6/V7/V8
      const delRes = await fetch(`${privBase}/seller/videos/${videoId}`, {
        method: "DELETE",
        headers: { Authorization: authHeader },
      });
      equal(delRes.status, 204);
      await delRes.body?.cancel();

      const feedAfter = await (await fetch(`${pubBase}/videos/feed`)).json();
      deepEqual(feedAfter.data, { items: [], next_cursor: null });
      const playAfter = await fetch(`${pubBase}/videos/${videoId}/playback`);
      equal(playAfter.status, 404);
      await playAfter.body?.cancel();
      const prodAfter = await fetch(`${pubBase}/videos/${videoId}/products`);
      equal(prodAfter.status, 404);
      await prodAfter.body?.cancel();
    } finally {
      await privateServer.shutdown();
      await publicServer.shutdown();
    }
  },
});
