import { deepEqual, equal, match, ok } from "node:assert/strict";
import postgres from "postgres";
import type {
  AiProvider,
  AiProviderCandidate,
} from "../../functions/_shared/ai_chat.ts";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  createPublicGateway,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import {
  createImageTokenSigner,
  createMemoryStorageAdapter,
} from "../../functions/_shared/storage.ts";
import { createMemoryQuotaStore } from "../../functions/_shared/video_quota.ts";
import { createMemoryVideoStorageAdapter } from "../../functions/_shared/video_storage.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";
import { buildSyntheticMp4 } from "./_video_test_helpers.ts";

const dsnName = "SMARTSHOP_VIDEO_AI_ACCESS_DB_URL";
const sealedDsnName = "SMARTSHOP_VIDEO_AI_SEALED_DB_URL";
const observerDsnName = "SMARTSHOP_VIDEO_AI_OBSERVER_DB_URL";
const allowedOrigins = ["https://app.smartshop.test"];

const ids = {
  sellerA: authIds.buyerA, // 10000000-...-0001 (owns shop1, active products 1,2,3,11)
  buyerB: authIds.buyerB, // 10000000-...-0002 (customer)
  sellerB: "10000000-0000-4000-8000-000000000003", // owns shop3, active product 10
  sellerEmpty: "10000000-0000-4000-8000-000000000005", // owns shop5, NO products!
  admin: authIds.admin, // 30000000-...-0001 (admin only)
  roleless: "30000000-0000-4000-8000-000000000002",
  shop1: "20000000-0000-4000-8000-000000000001",
  shop3: "20000000-0000-4000-8000-000000000003",
  catActive1: "30000000-0000-4000-8000-000000000001",
  product1: "40000000-0000-4000-8000-000000000001", // active, stock=2
  product2OutOfStock: "40000000-0000-4000-8000-000000000002", // active, stock=0, max bigint price
  product3: "40000000-0000-4000-8000-000000000003", // active, stock=1
  product4Draft: "40000000-0000-4000-8000-000000000004",
  product5Hidden: "40000000-0000-4000-8000-000000000005",
  product6Mod: "40000000-0000-4000-8000-000000000006",
  product8InactiveCat: "40000000-0000-4000-8000-000000000008",
  product9NoImg: "40000000-0000-4000-8000-000000000009",
  product10Shop3: "40000000-0000-4000-8000-000000000010",
  seededPublicVideo1: "60000000-0000-4000-8000-000000000001",
};

const fastStartFixtureUrl = new URL(
  "../fixtures/real_h264_aac_faststart.mp4",
  import.meta.url,
);

const JPEG_BYTES = new Uint8Array([
  0xff,
  0xd8,
  0xff,
  0xe0,
  0x00,
  0x10,
  0x4a,
  0x46,
  0x49,
  0x46,
  0x00,
  0x01,
]);

const sellerA = await signedHeaders({ sub: ids.sellerA });
const buyerB = await signedHeaders({
  sub: ids.buyerB,
  app_metadata: { roles: ["seller", "admin"] }, // forged metadata must be ignored
});
const sellerB = await signedHeaders({ sub: ids.sellerB });
const sellerEmpty = await signedHeaders({ sub: ids.sellerEmpty });
const admin = await signedHeaders({ sub: ids.admin });
const roleless = await signedHeaders({ sub: ids.roleless });

type Pool = ReturnType<typeof postgres>;

function openPool(url: string) {
  return postgres(url, {
    max: 1,
    ssl: false,
    fetch_types: false,
    prepare: false,
    onnotice: () => {},
  });
}

function dbTest(
  envVar: string,
  name: string,
  fn: (pool: Pool, other: Pool, observer?: Pool) => Promise<void>,
) {
  const url = Deno.permissions.querySync({ name: "env", variable: envVar })
      .state === "granted"
    ? Deno.env.get(envVar)
    : undefined;
  const observerUrl =
    Deno.permissions.querySync({ name: "env", variable: observerDsnName })
        .state === "granted"
      ? Deno.env.get(observerDsnName)
      : undefined;

  Deno.test({
    name,
    ignore: !url,
    async fn() {
      const pool = openPool(url!);
      const other = openPool(url!);
      const observer = observerUrl ? openPool(observerUrl) : undefined;
      try {
        await fn(pool, other, observer);
      } finally {
        await pool.end({ timeout: 5 });
        await other.end({ timeout: 5 });
        await observer?.end({ timeout: 5 });
      }
    },
  });
}

// ---------------------------------------------------------------------------
// 1. Offline JWT Gate Check across all 6 private 006 routes
// ---------------------------------------------------------------------------

Deno.test("T022 Video & AI private routes reject missing or forged JWT before touching PostgreSQL", async () => {
  let dbTouched = false;
  const untouchedPool = {
    begin() {
      dbTouched = true;
      return Promise.reject(new Error("DB must not be touched"));
    },
  } as unknown as Pool;

  const cursor = await createCatalogCursor(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const quoteSigner = await createQuoteSigner(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const gw = createPrivateGateway({
    pool: untouchedPool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    allowedOrigins,
    basePath: "/api-v1-private",
  });
  const forged = await signedHeaders({ sub: ids.sellerA }, true);

  for (
    const [method, path, body] of [
      [
        "POST",
        "/api-v1-private/seller/videos/upload-session",
        { content_type: "video/mp4", size_bytes: 2048 },
      ],
      [
        "POST",
        "/api-v1-private/seller/videos",
        { video_id: ids.seededPublicVideo1 },
      ],
      ["GET", "/api-v1-private/seller/videos", undefined],
      [
        "PATCH",
        `/api-v1-private/seller/videos/${ids.seededPublicVideo1}`,
        { caption: "x" },
      ],
      [
        "DELETE",
        `/api-v1-private/seller/videos/${ids.seededPublicVideo1}`,
        undefined,
      ],
      ["POST", "/api-v1-private/ai/chat", { question: "Có áo không?" }],
    ] as const
  ) {
    for (const hdr of [new Headers(), forged]) {
      const h = new Headers(hdr);
      if (body !== undefined) h.set("Content-Type", "application/json");
      const res = await gw(
        new Request(`https://fixture.invalid${path}`, {
          method,
          headers: h,
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
      equal(res.status, 401);
      equal((await res.json()).error.code, "UNAUTHENTICATED");
    }
  }
  equal(dbTouched, false);
});

// ---------------------------------------------------------------------------
// 2. Sealed Baseline (14 migrations, before migration #15): V1-V8 fail closed 503
// ---------------------------------------------------------------------------

dbTest(
  sealedDsnName,
  "T022 Sealed baseline (#14 before #15): all 8 Video routes fail closed with 503 SERVICE_UNAVAILABLE under app_runtime",
  async (pool) => {
    const cursor = await createCatalogCursor(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const quoteSigner = await createQuoteSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const videoStorage = createMemoryVideoStorageAdapter();
    const quota = createMemoryQuotaStore();

    const priv = createPrivateGateway({
      pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      videoStorage,
      quota,
      allowedOrigins,
      basePath: "/api-v1-private",
    });
    const pub = createPublicGateway({
      pool,
      cursor,
      videoStorage,
      allowedOrigins,
      basePath: "/api-v1-public",
    });

    for (
      const [gw, method, path, hdr, body] of [
        [
          priv,
          "POST",
          "/api-v1-private/seller/videos/upload-session",
          sellerA,
          { content_type: "video/mp4", size_bytes: 2048 },
        ],
        [
          priv,
          "POST",
          "/api-v1-private/seller/videos",
          sellerA,
          { video_id: ids.seededPublicVideo1 },
        ],
        [priv, "GET", "/api-v1-private/seller/videos", sellerA, undefined],
        [
          priv,
          "PATCH",
          `/api-v1-private/seller/videos/${ids.seededPublicVideo1}`,
          sellerA,
          { caption: "test" },
        ],
        [
          priv,
          "DELETE",
          `/api-v1-private/seller/videos/${ids.seededPublicVideo1}`,
          sellerA,
          undefined,
        ],
        [pub, "GET", "/api-v1-public/videos/feed", new Headers(), undefined],
        [
          pub,
          "GET",
          `/api-v1-public/videos/${ids.seededPublicVideo1}/playback`,
          new Headers(),
          undefined,
        ],
        [
          pub,
          "GET",
          `/api-v1-public/videos/${ids.seededPublicVideo1}/products`,
          new Headers(),
          undefined,
        ],
      ] as const
    ) {
      const h = new Headers(hdr);
      if (body !== undefined) h.set("Content-Type", "application/json");
      const res = await gw(
        new Request(`https://fixture.invalid${path}`, {
          method,
          headers: h,
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
      equal(res.status, 503, `${method} ${path} expected 503 on #14`);
      equal((await res.json()).error.code, "SERVICE_UNAVAILABLE");
    }
  },
);

// ---------------------------------------------------------------------------
// 3. Real PostgreSQL (#15 app_runtime) + Real HTTP Gateway: V1-V8 Full Lifecycle,
//    SQLSTATE P0V01-P0V07, Admin Hide, Cross-Seller, Concurrency & Q6
// ---------------------------------------------------------------------------

dbTest(
  dsnName,
  "T022 Real PostgreSQL (#15 app_runtime) + HTTP Gateway: V1-V8 upload/verify/link/publish, Guest feed/playback/products, Admin hide, cross-seller, 2-conn concurrency & Q6",
  async (pool, other, observer) => {
    ok(observer, "SMARTSHOP_VIDEO_AI_OBSERVER_DB_URL is required");
    const cursor = await createCatalogCursor(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const quoteSigner = await createQuoteSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const imageTokenSigner = await createImageTokenSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const imageStorage = createMemoryStorageAdapter();
    const videoStorage = createMemoryVideoStorageAdapter();
    const quota = createMemoryQuotaStore();

    // Seed existing fixture product images into mock private imageStorage so 005 resolver works end-to-end!
    for (const suffix of ["01", "02", "03", "10", "11"]) {
      imageStorage.seedObject(`fixture-private-path/${suffix}`, JPEG_BYTES);
    }

    const priv1 = createPrivateGateway({
      pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      storage: imageStorage,
      videoStorage,
      imageTokenSigner,
      quota,
      allowedOrigins,
      basePath: "/api-v1-private",
    });
    const priv2 = createPrivateGateway({
      pool: other,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      storage: imageStorage,
      videoStorage,
      imageTokenSigner,
      quota,
      allowedOrigins,
      basePath: "/api-v1-private",
    });
    const pub = createPublicGateway({
      pool,
      cursor,
      storage: imageStorage,
      videoStorage,
      allowedOrigins,
      basePath: "/api-v1-public",
    });

    const privServer = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      priv1,
    );
    const privServer2 = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      priv2,
    );
    const pubServer = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      pub,
    );

    const privBase = `http://127.0.0.1:${privServer.addr.port}/api-v1-private`;
    const privBase2 =
      `http://127.0.0.1:${privServer2.addr.port}/api-v1-private`;
    const pubBase = `http://127.0.0.1:${pubServer.addr.port}/api-v1-public`;

    async function httpCall(
      base: string,
      method: string,
      path: string,
      hdrs: Headers,
      expectedStatus: number,
      body?: unknown,
    ) {
      const h = new Headers(hdrs);
      if (body !== undefined) h.set("Content-Type", "application/json");
      const res = await fetch(`${base}${path}`, {
        method,
        headers: h,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      equal(res.headers.get("Cache-Control"), "no-store");
      ok(res.headers.get("X-Request-Id"));
      if (expectedStatus === 204) {
        equal(res.status, 204);
        await res.body?.cancel();
        return { res, json: null };
      }
      const json = await res.json();
      equal(
        res.status,
        expectedStatus,
        `${method} ${path} expected ${expectedStatus}, got ${res.status}: ${
          JSON.stringify(json)
        }`,
      );
      return { res, json };
    }

    try {
      const realMp4 = await Deno.readFile(fastStartFixtureUrl);

      // 1. Role denials: Buyer B (with forged JWT claims), Admin-only, Roleless -> 403 FORBIDDEN
      for (const badActor of [buyerB, admin, roleless]) {
        const denied = await httpCall(
          privBase,
          "GET",
          "/seller/videos",
          badActor,
          403,
        );
        equal(denied.json.error.code, "FORBIDDEN");
      }

      // 2. P0V03 -> 422 PRODUCT_LINK_INVALID when shop has NO eligible active products (Shop 5)
      const emptyShopRes = await httpCall(
        privBase,
        "POST",
        "/seller/videos/upload-session",
        sellerEmpty,
        422,
        { content_type: "video/mp4", size_bytes: realMp4.byteLength },
      );
      equal(emptyShopRes.json.error.code, "PRODUCT_LINK_INVALID");

      // 3. V1 -> TUS upload -> 2-Connection Concurrent V2 Finalize on real PostgreSQL!
      const v1 = await httpCall(
        privBase,
        "POST",
        "/seller/videos/upload-session",
        sellerA,
        201,
        { content_type: "video/mp4", size_bytes: realMp4.byteLength },
      );
      const videoId = v1.json.data.video_id as string;
      equal(v1.json.data.upload.transport, "tus");
      equal(Object.hasOwn(v1.json.data, "storage_path"), false);

      // V4 on pending video -> P0V04 409 VIDEO_NOT_READY
      const pendingPatch = await httpCall(
        privBase,
        "PATCH",
        `/seller/videos/${videoId}`,
        sellerA,
        409,
        { product_ids: [ids.product1] },
      );
      equal(pendingPatch.json.error.code, "VIDEO_NOT_READY");

      deepEqual(
        videoStorage.uploadWithTusGrant(
          v1.json.data.upload.upload_token,
          realMp4,
        ),
        { ok: true },
      );

      // Concurrent V2 finalize across 2 separate app_runtime DB pools (privBase & privBase2)
      const [finA, finB] = await Promise.all([
        httpCall(privBase, "POST", "/seller/videos", sellerA, 200, {
          video_id: videoId,
        }),
        httpCall(privBase2, "POST", "/seller/videos", sellerA, 200, {
          video_id: videoId,
        }),
      ]);
      equal(finA.json.data.upload_status, "ready");
      equal(finA.json.data.duration_ms, 3000);
      deepEqual(finB.json.data, finA.json.data);

      // 4. V4 atomic rollback on invalid product links (cross-shop, draft, hidden, moderated, inactive-cat, no-image)
      for (
        const invalidPid of [
          ids.product10Shop3,
          ids.product4Draft,
          ids.product5Hidden,
          ids.product6Mod,
          ids.product8InactiveCat,
          ids.product9NoImg,
        ]
      ) {
        const badLink = await httpCall(
          privBase,
          "PATCH",
          `/seller/videos/${videoId}`,
          sellerA,
          422,
          {
            caption: "Must rollback on SQL failure",
            product_ids: [ids.product1, invalidPid],
            is_public: true,
          },
        );
        equal(badLink.json.error.code, "PRODUCT_LINK_INVALID");
      }
      // Confirm caption & is_public were rolled back in PostgreSQL!
      const [afterRollback] =
        await observer`select caption, is_public from app.videos where id = ${videoId}::uuid`;
      equal(afterRollback.caption, null);
      equal(afterRollback.is_public, false);

      // 5. V4 attach 2 valid products (product1 in-stock + product2 out-of-stock) & publish!
      const published = await httpCall(
        privBase,
        "PATCH",
        `/seller/videos/${videoId}`,
        sellerA,
        200,
        {
          caption: "Phối đồ mới cực đẹp",
          product_ids: [ids.product2OutOfStock, ids.product1],
          is_public: true,
        },
      );
      equal(published.json.data.is_public, true);
      deepEqual(published.json.data.product_ids, [
        ids.product1,
        ids.product2OutOfStock,
      ]);

      // 6. Guest V6 feed -> V7 playback -> V8 linked products (with real 005 image path resolution!)
      const feed = await httpCall(
        pubBase,
        "GET",
        "/videos/feed?limit=10",
        new Headers(),
        200,
      );
      const card = feed.json.data.items.find(
        (x: { id: string }) => x.id === videoId,
      );
      ok(card, "Published video must appear in Guest feed");
      equal(card.caption, "Phối đồ mới cực đẹp");
      equal(card.duration_ms, 3000);
      equal(card.shop_id, ids.shop1);

      const playback = await httpCall(
        pubBase,
        "GET",
        `/videos/${videoId}/playback`,
        new Headers(),
        200,
      );
      ok(playback.json.data.url.startsWith("https://"));
      const rangeSeek = videoStorage.readSignedPlayback(
        playback.json.data.url,
        {
          start: 0,
          endInclusive: 31,
        },
      );
      equal(rangeSeek.ok, true);

      const linkedProds = await httpCall(
        pubBase,
        "GET",
        `/videos/${videoId}/products`,
        new Headers(),
        200,
      );
      equal(linkedProds.json.data.items.length, 2);
      // Both have signed HTTPS thumbnail_url resolved via app.resolve_public_product_image_path!
      for (const item of linkedProds.json.data.items) {
        ok(item.thumbnail_url.startsWith("https://"));
        equal(Object.hasOwn(item, "images"), false);
      }
      const p2Card = linkedProds.json.data.items.find(
        (x: { id: string }) => x.id === ids.product2OutOfStock,
      );
      equal(p2Card.in_stock, false);
      equal(p2Card.price_amount, "9223372036854775807");

      // 7. Cross-seller isolation: Seller B receives 404 on V2, V4, V5 for Seller A's video
      await httpCall(privBase, "POST", "/seller/videos", sellerB, 404, {
        video_id: videoId,
      });
      await httpCall(
        privBase,
        "PATCH",
        `/seller/videos/${videoId}`,
        sellerB,
        404,
        { caption: "Tamper" },
      );
      await httpCall(
        privBase,
        "DELETE",
        `/seller/videos/${videoId}`,
        sellerB,
        404,
      );

      // 8. Q6 test on a second published video linked ONLY to product3 -> hide product3 -> V7 200, V8 200 []!
      const q6Open = await httpCall(
        privBase,
        "POST",
        "/seller/videos/upload-session",
        sellerA,
        201,
        { content_type: "video/mp4", size_bytes: realMp4.byteLength },
      );
      const q6Vid = q6Open.json.data.video_id as string;
      videoStorage.uploadWithTusGrant(
        q6Open.json.data.upload.upload_token,
        realMp4,
      );
      await httpCall(privBase, "POST", "/seller/videos", sellerA, 200, {
        video_id: q6Vid,
      });
      await httpCall(
        privBase,
        "PATCH",
        `/seller/videos/${q6Vid}`,
        sellerA,
        200,
        { product_ids: [ids.product3], is_public: true },
      );
      // Seller A hides product3 via 005 Seller Products API
      await httpCall(
        privBase,
        "PATCH",
        `/seller/products/${ids.product3}`,
        sellerA,
        200,
        { status: "hidden" },
      );
      // Q6: Video playback remains 200, while V8 products returns 200 empty array!
      await httpCall(
        pubBase,
        "GET",
        `/videos/${q6Vid}/playback`,
        new Headers(),
        200,
      );
      const q6Prods = await httpCall(
        pubBase,
        "GET",
        `/videos/${q6Vid}/products`,
        new Headers(),
        200,
      );
      deepEqual(q6Prods.json.data, { items: [], next_cursor: null });
      // Restore product3 back to active for clean state
      await httpCall(
        privBase,
        "PATCH",
        `/seller/products/${ids.product3}`,
        sellerA,
        200,
        { status: "active" },
      );

      // 9. Admin Hide via 004 endpoint -> immediate V6/V7/V8 denial, 1 audit log, Seller republish blocked!
      const hide1 = await httpCall(
        privBase,
        "PATCH",
        `/admin/content/${videoId}/visibility`,
        admin,
        200,
        { resource_type: "video", visible: false },
      );
      equal(hide1.json.data.visible, false);
      // Repeated Admin hide is idempotent and writes NO second audit log
      await httpCall(
        privBase,
        "PATCH",
        `/admin/content/${videoId}/visibility`,
        admin,
        200,
        { resource_type: "video", visible: false },
      );
      const [auditCount] =
        await observer`select count(*)::int as c from app.audit_logs where target_type = 'video' and target_id = ${videoId}::uuid`;
      equal(auditCount.c, 1);

      // Immediately absent from V6 and 404 on V7/V8!
      const feedAfterMod = await httpCall(
        pubBase,
        "GET",
        "/videos/feed?limit=20",
        new Headers(),
        200,
      );
      equal(
        feedAfterMod.json.data.items.some(
          (x: { id: string }) => x.id === videoId,
        ),
        false,
      );
      await httpCall(
        pubBase,
        "GET",
        `/videos/${videoId}/playback`,
        new Headers(),
        404,
      );
      await httpCall(
        pubBase,
        "GET",
        `/videos/${videoId}/products`,
        new Headers(),
        404,
      );

      // Seller A cannot override Admin moderation flag (409 VIDEO_NOT_READY)
      await httpCall(
        privBase,
        "PATCH",
        `/seller/videos/${videoId}`,
        sellerA,
        200,
        {
          is_public: false,
        },
      );
      const repubBlocked = await httpCall(
        privBase,
        "PATCH",
        `/seller/videos/${videoId}`,
        sellerA,
        409,
        { is_public: true },
      );
      equal(repubBlocked.json.error.code, "VIDEO_NOT_READY");

      // 10. Invalid codec permanent reject (P0V06) & Pending/Rejected upload expiry (P0V05 -> 410, P0V06 -> 422)
      const hevcBytes = buildSyntheticMp4({ videoCodec: "hvc1" });
      const badOpen = await httpCall(
        privBase,
        "POST",
        "/seller/videos/upload-session",
        sellerA,
        201,
        { content_type: "video/mp4", size_bytes: hevcBytes.byteLength },
      );
      const badVid = badOpen.json.data.video_id as string;
      videoStorage.uploadWithTusGrant(
        badOpen.json.data.upload.upload_token,
        hevcBytes,
      );
      const rejRes = await httpCall(
        privBase,
        "POST",
        "/seller/videos",
        sellerA,
        422,
        { video_id: badVid },
      );
      equal(rejRes.json.error.code, "MEDIA_INVALID");

      // Insert an already-expired rejected video and an already-expired pending video via app_owner
      // (videos_protect_update_trg protects UPDATE immutability even against superuser).
      const expiredRejVid = "60000000-0000-4000-8000-000000000091";
      const expiredPenVid = "60000000-0000-4000-8000-000000000092";
      await observer`
        insert into app.videos (id, shop_id, storage_path, upload_status, upload_expires_at)
        values
          (${expiredRejVid}::uuid, ${ids.shop1}::uuid, ${`videos/${ids.shop1}/${expiredRejVid}/2048.mp4`}, 'rejected', clock_timestamp() - interval '1 minute'),
          (${expiredPenVid}::uuid, ${ids.shop1}::uuid, ${`videos/${ids.shop1}/${expiredPenVid}/2048.mp4`}, 'pending',  clock_timestamp() - interval '1 second')
      `;
      // Rejected video past expiry STILL returns 422 MEDIA_INVALID (AC02/AC11)
      const rejAfterExp = await httpCall(
        privBase,
        "POST",
        "/seller/videos",
        sellerA,
        422,
        { video_id: expiredRejVid },
      );
      equal(rejAfterExp.json.error.code, "MEDIA_INVALID");

      // Pending video past expiry returns 410 UPLOAD_EXPIRED (P0V05)
      const expRes = await httpCall(
        privBase,
        "POST",
        "/seller/videos",
        sellerA,
        410,
        { video_id: expiredPenVid },
      );
      equal(expRes.json.error.code, "UPLOAD_EXPIRED");

      // 11. V5 Soft Delete idempotency (204 twice) & post-delete 404
      await httpCall(
        privBase,
        "DELETE",
        `/seller/videos/${q6Vid}`,
        sellerA,
        204,
      );
      await httpCall(
        privBase,
        "DELETE",
        `/seller/videos/${q6Vid}`,
        sellerA,
        204,
      );
      await httpCall(privBase, "GET", "/seller/videos", sellerA, 200).then(
        ({ json }) => {
          equal(
            json.data.items.some((x: { id: string }) => x.id === q6Vid),
            false,
          );
        },
      );
    } finally {
      await privServer.shutdown();
      await privServer2.shutdown();
      await pubServer.shutdown();
    }
  },
);

// ---------------------------------------------------------------------------
// 4. Real PostgreSQL (#15 app_runtime) + HTTP Gateway: AI Shopping Assistant (POST /ai/chat)
// ---------------------------------------------------------------------------

dbTest(
  dsnName,
  "T022 Real PostgreSQL (#15 app_runtime) + HTTP Gateway: POST /ai/chat Vietnamese catalog grounding, strict price bound, re-read on DB mutation & product detail link",
  async (pool, _other, observer) => {
    ok(observer);
    const cursor = await createCatalogCursor(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const quoteSigner = await createQuoteSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const imageTokenSigner = await createImageTokenSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const imageStorage = createMemoryStorageAdapter();
    const quota = createMemoryQuotaStore();

    for (const suffix of ["01", "02", "03", "10", "11"]) {
      imageStorage.seedObject(`fixture-private-path/${suffix}`, JPEG_BYTES);
    }

    let onBeforeProviderReturn: (() => Promise<void>) | null = null;
    let lastCandidates: readonly AiProviderCandidate[] = [];

    const mockAiProvider: AiProvider = {
      async selectProducts(input) {
        lastCandidates = input.candidates;
        if (onBeforeProviderReturn) {
          await onBeforeProviderReturn();
        }
        return {
          status: "answered",
          selected_product_ids: input.candidates.map((c) => c.id),
        };
      },
    };

    const priv = createPrivateGateway({
      pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      storage: imageStorage,
      imageTokenSigner,
      quota,
      aiProvider: mockAiProvider,
      allowedOrigins,
      basePath: "/api-v1-private",
    });
    const pub = createPublicGateway({
      pool,
      cursor,
      storage: imageStorage,
      allowedOrigins,
      basePath: "/api-v1-public",
    });

    const privServer = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      priv,
    );
    const pubServer = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      pub,
    );
    const privBase = `http://127.0.0.1:${privServer.addr.port}/api-v1-private`;
    const pubBase = `http://127.0.0.1:${pubServer.addr.port}/api-v1-public`;

    // Helper to create & activate a real catalog product via Seller A HTTP API
    async function seedRealProduct(
      name: string,
      priceAmount: string,
      attributes: Record<string, unknown>,
      status: "active" | "hidden" = "active",
      stockQuantity = 3,
    ): Promise<string> {
      const created = await (
        await fetch(`${privBase}/seller/products`, {
          method: "POST",
          headers: {
            Authorization: sellerA.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name,
            category_id: ids.catActive1,
            price_amount: priceAmount,
            attributes,
          }),
        })
      ).json();
      const pid = created.data.id as string;

      const up = await (
        await fetch(`${privBase}/seller/products/${pid}/image-upload-session`, {
          method: "POST",
          headers: {
            Authorization: sellerA.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            content_type: "image/jpeg",
            size_bytes: JPEG_BYTES.byteLength,
          }),
        })
      ).json();
      imageStorage.uploadWithGrant(up.data.upload_token, JPEG_BYTES);

      await (
        await fetch(`${privBase}/seller/products/${pid}`, {
          method: "PATCH",
          headers: {
            Authorization: sellerA.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            status,
            stock_quantity: stockQuantity,
            expected_stock_quantity: 0,
            images: [{ position: 0, image_token: up.data.image_token }],
          }),
        })
      ).json();
      return pid;
    }

    try {
      const blue299Id = await seedRealProduct(
        "Áo thun xanh thoáng mát",
        "299000",
        { color: "xanh", material: "cotton" },
      );
      await seedRealProduct(
        "Áo thun xanh đúng ba trăm",
        "300000",
        { color: "xanh", material: "cotton" },
      );
      await seedRealProduct(
        "Áo thun đỏ tươi",
        "250000",
        { color: "đỏ", material: "cotton" },
      );
      await seedRealProduct(
        "Áo thun xanh bị ẩn",
        "199000",
        { color: "xanh", material: "cotton" },
        "hidden",
      );

      // 1. AC08 grounded query against real PostgreSQL catalog!
      const chatRes = await fetch(`${privBase}/ai/chat`, {
        method: "POST",
        headers: {
          Authorization: buyerB.get("Authorization")!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: "Có áo thun xanh dưới 300.000 đồng không?",
        }),
      });
      equal(chatRes.status, 200);
      const chatJson = await chatRes.json();
      equal(chatJson.data.status, "answered");
      match(chatJson.data.message, /299\.000/);
      deepEqual(chatJson.data.products, [
        {
          id: blue299Id,
          name: "Áo thun xanh thoáng mát",
          price_amount: "299000",
          currency: "VND",
          in_stock: true,
          product_path: `/products/${blue299Id}`,
        },
      ]);
      // Confirm 300.000, red, and hidden products were excluded BEFORE calling LLM
      deepEqual(lastCandidates.map((c) => c.id), [blue299Id]);

      // 2. Product path returned by AI opens the exact public product detail (200)
      const detailRes = await fetch(
        `${pubBase}${chatJson.data.products[0].product_path}`,
      );
      equal(detailRes.status, 200);
      const detailJson = await detailRes.json();
      equal(detailJson.data.id, blue299Id);

      // 3. AC09 live Seller HTTP mutation on second connection while waiting for LLM: price drops to 275000 & stock -> 0
      const priv2 = createPrivateGateway({
        pool: _other,
        authenticate: requireActor,
        cursor,
        quoteSigner,
        storage: imageStorage,
        imageTokenSigner,
        quota,
        allowedOrigins,
        basePath: "/api-v1-private",
      });
      onBeforeProviderReturn = async () => {
        const patchRes = await priv2(
          new Request(
            `https://fixture.invalid/api-v1-private/seller/products/${blue299Id}`,
            {
              method: "PATCH",
              headers: {
                Authorization: sellerA.get("Authorization")!,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                price_amount: "275000",
                stock_quantity: 0,
                expected_stock_quantity: 3,
              }),
            },
          ),
        );
        equal(patchRes.status, 200);
      };
      const mutatedRes = await (
        await fetch(`${privBase}/ai/chat`, {
          method: "POST",
          headers: {
            Authorization: buyerB.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question: "Có áo thun xanh dưới 300.000 đồng không?",
          }),
        })
      ).json();
      equal(mutatedRes.data.status, "answered");
      equal(mutatedRes.data.products[0].price_amount, "275000");
      equal(mutatedRes.data.products[0].in_stock, false);

      // 4. AC09 live Seller HTTP mutation disqualifying candidate (price jumps to 350000 >= 300000) -> 200 no_match!
      onBeforeProviderReturn = async () => {
        const patchRes = await priv2(
          new Request(
            `https://fixture.invalid/api-v1-private/seller/products/${blue299Id}`,
            {
              method: "PATCH",
              headers: {
                Authorization: sellerA.get("Authorization")!,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                price_amount: "350000",
              }),
            },
          ),
        );
        equal(patchRes.status, 200);
      };
      const disqualifiedRes = await (
        await fetch(`${privBase}/ai/chat`, {
          method: "POST",
          headers: {
            Authorization: buyerB.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question: "Có áo thun xanh dưới 300.000 đồng không?",
          }),
        })
      ).json();
      equal(disqualifiedRes.data.status, "no_match");
      deepEqual(disqualifiedRes.data.products, []);
    } finally {
      await privServer.shutdown();
      await pubServer.shutdown();
    }
  },
);
