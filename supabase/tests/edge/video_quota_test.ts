import { deepEqual, equal, ok } from "node:assert/strict";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  tryLoadQuotaFromEnv,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import {
  createImageTokenSigner,
  createMemoryStorageAdapter,
} from "../../functions/_shared/storage.ts";
import {
  createFailClosedQuotaStore,
  createMemoryQuotaStore,
  createRedisRestQuotaStore,
  enforceQuota,
} from "../../functions/_shared/video_quota.ts";
import { createMemoryVideoStorageAdapter } from "../../functions/_shared/video_storage.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";
import { createMockVideoDb } from "./_video_test_helpers.ts";

const allowedOrigins = ["https://app.smartshop.test"];
const shopAId = "20000000-0000-4000-8000-000000000001";
const shopBId = "20000000-0000-4000-8000-000000000003";
const sellerAId = authIds.buyerA;
const sellerBId = "10000000-0000-4000-8000-000000000003";
const prodAId = "40000000-0000-4000-8000-000000000001";
const prodBId = "40000000-0000-4000-8000-000000000010";
const catId = "30000000-0000-4000-8000-000000000001";

const sellerAHeaders = await signedHeaders({ sub: sellerAId });
const sellerBHeaders = await signedHeaders({ sub: sellerBId });

Deno.test("T005 Shared media quota across two gateway instances: 10 combined image+video/60s, independent accounts, window reset, and fail-closed outage", async () => {
  let clock = Date.UTC(2026, 11, 18, 10, 0, 0);
  const cursor = await createCatalogCursor(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const quoteSigner = await createQuoteSigner(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const imageTokenSigner = await createImageTokenSigner(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const imageStorage = createMemoryStorageAdapter({ now: () => clock });
  const videoStorage = createMemoryVideoStorageAdapter({ now: () => clock });
  const sharedQuota = createMemoryQuotaStore({ now: () => clock });

  const db = createMockVideoDb({
    now: () => clock,
    shops: [
      { id: shopAId, sellerId: sellerAId, sellerActive: true },
      { id: shopBId, sellerId: sellerBId, sellerActive: true },
    ],
    products: [
      {
        id: prodAId,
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
        id: prodBId,
        shopId: shopBId,
        categoryId: catId,
        categoryActive: true,
        name: "Quần jeans",
        priceAmount: "350000",
        status: "active",
        moderationHidden: false,
        inStock: true,
        images: [{ id: "50000000-0000-4000-8000-000000000002", position: 0 }],
        createdAt: "2026-12-18T09:00:00.000000Z",
      },
    ],
  });

  const instance1 = createPrivateGateway({
    pool: db.pool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    storage: imageStorage,
    videoStorage,
    imageTokenSigner,
    quota: sharedQuota,
    allowedOrigins,
    now: () => clock,
  });
  const instance2 = createPrivateGateway({
    pool: db.pool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    storage: imageStorage,
    videoStorage,
    imageTokenSigner,
    quota: sharedQuota,
    allowedOrigins,
    now: () => clock,
  });

  function postJson(
    gw: typeof instance1,
    path: string,
    headers: Headers,
    body: unknown,
  ) {
    const h = new Headers(headers);
    h.set("Content-Type", "application/json");
    return gw(
      new Request(`https://api.smartshop.test${path}`, {
        method: "POST",
        headers: h,
        body: JSON.stringify(body),
      }),
    );
  }

  const calls: Promise<Response>[] = [];
  for (let i = 0; i < 6; i++) {
    calls.push(
      postJson(
        instance1,
        "/seller/videos/upload-session",
        sellerAHeaders,
        { content_type: "video/mp4", size_bytes: 2048 },
      ),
    );
  }
  for (let i = 0; i < 4; i++) {
    calls.push(
      postJson(
        instance2,
        `/seller/products/${prodAId}/image-upload-session`,
        sellerAHeaders,
        { content_type: "image/jpeg", size_bytes: 1024 },
      ),
    );
  }
  const results = await Promise.all(calls);
  for (const res of results) {
    equal(res.status, 201);
  }
  equal(db.getOpenUploadCalls(), 6);

  const limitedVideo = await postJson(
    instance2,
    "/seller/videos/upload-session",
    sellerAHeaders,
    { content_type: "video/mp4", size_bytes: 2048 },
  );
  equal(limitedVideo.status, 429);
  equal(limitedVideo.headers.get("Cache-Control"), "no-store");
  const retryAfter = Number(limitedVideo.headers.get("Retry-After"));
  ok(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 60);
  const limitedBody = await limitedVideo.json();
  equal(limitedBody.error.code, "RATE_LIMITED");
  equal(db.getOpenUploadCalls(), 6);

  const limitedImage = await postJson(
    instance1,
    `/seller/products/${prodAId}/image-upload-session`,
    sellerAHeaders,
    { content_type: "image/png", size_bytes: 1024 },
  );
  equal(limitedImage.status, 429);
  equal((await limitedImage.json()).error.code, "RATE_LIMITED");

  const sellerBRes = await postJson(
    instance1,
    "/seller/videos/upload-session",
    sellerBHeaders,
    { content_type: "video/mp4", size_bytes: 2048 },
  );
  equal(sellerBRes.status, 201);

  clock += 60_000;
  const recoveredRes = await postJson(
    instance1,
    "/seller/videos/upload-session",
    sellerAHeaders,
    { content_type: "video/mp4", size_bytes: 2048 },
  );
  equal(recoveredRes.status, 201);

  sharedQuota.setUnavailable(true);
  const outageRes = await postJson(
    instance1,
    "/seller/videos/upload-session",
    sellerAHeaders,
    { content_type: "video/mp4", size_bytes: 2048 },
  );
  equal(outageRes.status, 503);
  equal((await outageRes.json()).error.code, "SERVICE_UNAVAILABLE");
});

Deno.test("T006 Production quota wiring & Redis REST Lua adapter: never uses memory adapter when Redis env is absent, enforces atomic EVAL & fails closed on error", async () => {
  // 1. Missing Redis env vars in production entrypoint MUST return fail-closed quota store (503), never memory!
  const unconfigured = tryLoadQuotaFromEnv(() => undefined);
  let errCode = "";
  try {
    await enforceQuota(unconfigured, "media_upload", sellerAId, Date.now());
  } catch (err) {
    errCode = (err as { code?: string }).code ?? "";
  }
  equal(errCode, "SERVICE_UNAVAILABLE");

  const failClosed = createFailClosedQuotaStore();
  let errCode2 = "";
  try {
    await enforceQuota(failClosed, "ai_chat", sellerAId, Date.now());
  } catch (err) {
    errCode2 = (err as { code?: string }).code ?? "";
  }
  equal(errCode2, "SERVICE_UNAVAILABLE");

  // 2. Simulated distributed Redis server backing two separate Redis REST quota adapters
  const zsets = new Map<string, { score: number; member: string }[]>();
  let simulateFailure = false;
  const mockRedisFetch: typeof fetch = (_input, init) => {
    if (simulateFailure) {
      return Promise.resolve(
        new Response(JSON.stringify({ error: "ERR LOADING" }), {
          status: 500,
        }),
      );
    }
    const cmd = JSON.parse(String(init?.body ?? "[]")) as string[];
    equal(cmd[0], "EVAL");
    ok(cmd[1].includes("ZREMRANGEBYSCORE"));
    equal(cmd[2], "1");
    const key = cmd[3];
    ok(cmd[1].includes("redis.call('TIME')"));
    equal(key.includes(sellerAId), false);
    const nowMs = clock;
    const windowMs = Number(cmd[4]);
    const limit = Number(cmd[5]);
    const member = cmd[6];

    const list = (zsets.get(key) ?? []).filter(
      (x) => x.score > nowMs - windowMs,
    );
    if (list.length >= limit) {
      zsets.set(key, list);
      const waitMs = Math.max(1, list[0].score + windowMs - nowMs);
      const retrySec = Math.max(1, Math.ceil(waitMs / 1000));
      return Promise.resolve(
        new Response(JSON.stringify({ result: [0, retrySec] }), {
          status: 200,
        }),
      );
    }
    list.push({ score: nowMs, member });
    zsets.set(key, list);
    return Promise.resolve(
      new Response(
        JSON.stringify({
          result: [1, limit - list.length, list[0].score + windowMs],
        }),
        { status: 200 },
      ),
    );
  };

  const clock = 1_700_000_000_000;
  const nodeA = createRedisRestQuotaStore({
    restUrl: "https://redis.smartshop.test",
    restToken: "mock-redis-token",
    fetchImpl: mockRedisFetch,
  });
  const nodeB = createRedisRestQuotaStore({
    restUrl: "https://redis.smartshop.test",
    restToken: "mock-redis-token",
    fetchImpl: mockRedisFetch,
  });

  // Consume 6 ai_chat tokens across nodeA (3) and nodeB (3)
  for (let i = 0; i < 3; i++) {
    equal((await nodeA.consume("ai_chat", sellerAId, clock)).allowed, true);
    equal((await nodeB.consume("ai_chat", sellerAId, clock)).allowed, true);
  }
  // 7th request is rate-limited across nodes
  deepEqual(await nodeA.consume("ai_chat", sellerAId, clock), {
    allowed: false,
    retryAfterSeconds: 60,
  });

  // Upstream Redis error fails closed with SERVICE_UNAVAILABLE
  simulateFailure = true;
  let redisErrCode = "";
  try {
    await enforceQuota(nodeA, "ai_chat", sellerAId, clock);
  } catch (err) {
    redisErrCode = (err as { code?: string }).code ?? "";
  }
  equal(redisErrCode, "SERVICE_UNAVAILABLE");
});

Deno.test("T006b Approved API §12.1 checkout_confirm scope: 30 POST /checkout (including reconciliation retries) per Customer/60s, quote excluded, fail-closed on outage", async () => {
  let clock = Date.UTC(2026, 11, 18, 12, 0, 0);
  const cursor = await createCatalogCursor(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const quoteSigner = await createQuoteSigner(
    crypto.getRandomValues(new Uint8Array(32)),
  );
  const sharedQuota = createMemoryQuotaStore({ now: () => clock });

  const buyerAHeaders = await signedHeaders({ sub: authIds.buyerA });
  const buyerBHeaders = await signedHeaders({ sub: authIds.buyerB });
  const cartItemId = "80000000-0000-4000-8000-000000000001";
  const addressId = "90000000-0000-4000-8000-000000000001";
  const orderId = "70000000-0000-4000-8000-000000000001";

  let quoteCalls = 0;
  let registerCalls = 0;

  const mockCheckoutPool = {
    async begin<T>(
      cb: (
        sql: (strings: TemplateStringsArray) => Promise<unknown[]>,
      ) => Promise<T>,
    ): Promise<T> {
      const sql = (strings: TemplateStringsArray): Promise<unknown[]> => {
        const text = strings.join("?");
        if (text.includes("current_user = 'app_runtime'")) {
          return Promise.resolve([{ safe: true }]);
        }
        if (text.includes("set_config('app.actor_id'")) {
          return Promise.resolve([]);
        }
        if (text.includes("app.cart_has_buyer_access()")) {
          return Promise.resolve([{ allowed: true }]);
        }
        if (text.includes("app.quote_checkout")) {
          quoteCalls++;
          return Promise.resolve([{
            quote: {
              shop_id: shopAId,
              total_amount: "250000",
              items: [{
                cart_item_id: cartItemId,
                product_id: prodAId,
                product_name: "Áo thun xanh",
                quantity: 1,
                unit_price: "250000",
              }],
            },
          }]);
        }
        if (text.includes("app.register_checkout")) {
          registerCalls++;
          return Promise.resolve([{
            result: { action: "succeeded", order_id: orderId },
          }]);
        }
        throw new Error(`Unexpected SQL in checkout quota test: ${text}`);
      };
      return await cb(sql);
    },
  } as unknown as Parameters<typeof createPrivateGateway>[0]["pool"];

  const gw1 = createPrivateGateway({
    pool: mockCheckoutPool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    quota: sharedQuota,
    allowedOrigins,
    now: () => clock,
  });
  const gw2 = createPrivateGateway({
    pool: mockCheckoutPool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    quota: sharedQuota,
    allowedOrigins,
    now: () => clock,
  });

  // 1. POST /checkout/quote is NOT subject to checkout_confirm quota (API §12.1)
  let quoteToken = "";
  for (let i = 0; i < 35; i++) {
    const h = new Headers(buyerAHeaders);
    h.set("Content-Type", "application/json");
    const res = await gw1(
      new Request("https://api.smartshop.test/checkout/quote", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          cart_item_ids: [cartItemId],
          address_id: addressId,
          payment_method: "demo_cod",
        }),
      }),
    );
    equal(res.status, 200);
    const body = await res.json();
    quoteToken = body.data.quote_token;
  }
  equal(quoteCalls, 35);

  // 2. Missing Idempotency-Key returns 400 IDEMPOTENCY_KEY_INVALID before consuming quota
  {
    const h = new Headers(buyerAHeaders);
    h.set("Content-Type", "application/json");
    const res = await gw1(
      new Request("https://api.smartshop.test/checkout", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          cart_item_ids: [cartItemId],
          address_id: addressId,
          payment_method: "demo_cod",
          quote_token: quoteToken,
        }),
      }),
    );
    equal(res.status, 400);
    equal((await res.json()).error.code, "IDEMPOTENCY_KEY_INVALID");
  }

  // 3. 30 POST /checkout calls (including same-key reconciliation retries) across gw1 & gw2 succeed
  const idemKey = "60000000-0000-4000-8000-000000000001";
  for (let i = 0; i < 30; i++) {
    const gw = i % 2 === 0 ? gw1 : gw2;
    const h = new Headers(buyerAHeaders);
    h.set("Content-Type", "application/json");
    h.set("Idempotency-Key", idemKey);
    const res = await gw(
      new Request("https://api.smartshop.test/checkout", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          cart_item_ids: [cartItemId],
          address_id: addressId,
          payment_method: "demo_cod",
          quote_token: quoteToken,
        }),
      }),
    );
    equal(res.status, 200);
  }
  equal(registerCalls, 30);

  // 4. 31st POST /checkout for buyerA returns 429 RATE_LIMITED + Retry-After BEFORE touching DB
  {
    const h = new Headers(buyerAHeaders);
    h.set("Content-Type", "application/json");
    h.set("Idempotency-Key", idemKey);
    const limited = await gw2(
      new Request("https://api.smartshop.test/checkout", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          cart_item_ids: [cartItemId],
          address_id: addressId,
          payment_method: "demo_cod",
          quote_token: quoteToken,
        }),
      }),
    );
    equal(limited.status, 429);
    const retryAfter = Number(limited.headers.get("Retry-After"));
    ok(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 60);
    equal((await limited.json()).error.code, "RATE_LIMITED");
    equal(registerCalls, 30);
  }

  // 5. buyerB has an independent 30/60s checkout_confirm budget
  {
    const h = new Headers(buyerBHeaders);
    h.set("Content-Type", "application/json");
    h.set("Idempotency-Key", "60000000-0000-4000-8000-000000000002");
    const resB = await gw1(
      new Request("https://api.smartshop.test/checkout", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          cart_item_ids: [cartItemId],
          address_id: addressId,
          payment_method: "demo_cod",
          quote_token: quoteToken,
        }),
      }),
    );
    equal(resB.status, 200);
    equal(registerCalls, 31);
  }

  // 6. Window reset & fail-closed outage behavior
  clock += 60_000;
  sharedQuota.setUnavailable(true);
  {
    const h = new Headers(buyerAHeaders);
    h.set("Content-Type", "application/json");
    h.set("Idempotency-Key", idemKey);
    const outage = await gw1(
      new Request("https://api.smartshop.test/checkout", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          cart_item_ids: [cartItemId],
          address_id: addressId,
          payment_method: "demo_cod",
          quote_token: quoteToken,
        }),
      }),
    );
    equal(outage.status, 503);
    equal((await outage.json()).error.code, "SERVICE_UNAVAILABLE");
    equal(registerCalls, 31);
  }
});

const canBindLoopback =
  Deno.permissions.querySync({ name: "net", host: "127.0.0.1" }).state ===
    "granted";

Deno.test({
  name:
    "T006c Loopback HTTP Upstash Redis REST server: HTTPS enforcement, atomic concurrent multi-instance EVAL, PEXPIRE TTL eviction, and timeout/auth fail-closed",
  ignore: !canBindLoopback,
  async fn() {
    // Default createRedisRestQuotaStore strictly rejects HTTP even on loopback
    let threwHttps = false;
    try {
      createRedisRestQuotaStore({
        restUrl: "http://127.0.0.1:6379",
        restToken: "secret",
      });
    } catch {
      threwHttps = true;
    }
    equal(threwHttps, true);

    // allowHttpLoopback still rejects non-loopback HTTP hosts
    let threwNonLoopback = false;
    try {
      createRedisRestQuotaStore({
        restUrl: "http://redis.smartshop.test",
        restToken: "secret",
        allowHttpLoopback: true,
      });
    } catch {
      threwNonLoopback = true;
    }
    equal(threwNonLoopback, true);

    // Start real loopback HTTP Upstash-compatible Redis EVAL server
    const expectedToken = "upstash-local-test-token-11b";
    let serverNowMs = 1_700_000_000_000;
    let mode: "ok" | "http500" | "redis_error" | "slow" = "ok";

    type ZSetBucket = {
      entries: { score: number; member: string }[];
      expiresAtMs: number | null;
    };
    const store = new Map<string, ZSetBucket>();

    function evictExpiredKeys() {
      for (const [k, bucket] of store.entries()) {
        if (bucket.expiresAtMs !== null && bucket.expiresAtMs <= serverNowMs) {
          store.delete(k);
        }
      }
    }

    const ac = new AbortController();
    const server = Deno.serve(
      {
        hostname: "127.0.0.1",
        port: 0,
        signal: ac.signal,
        onListen: () => {},
      },
      async (req) => {
        if (req.headers.get("Authorization") !== `Bearer ${expectedToken}`) {
          return new Response(JSON.stringify({ error: "WRONGPASS" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (mode === "slow") {
          await new Promise((r) => setTimeout(r, 200));
          return new Response(JSON.stringify({ result: [1, 5, 0] }), {
            status: 200,
          });
        }
        if (mode === "http500") {
          return new Response("Internal Error", { status: 500 });
        }
        if (mode === "redis_error") {
          return new Response(
            JSON.stringify({ error: "CLUSTERDOWN The cluster is down" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        const cmd = (await req.json()) as string[];
        if (cmd[0] !== "EVAL" || cmd[2] !== "1") {
          return new Response(
            JSON.stringify({ error: "ERR unsupported command" }),
            { status: 400 },
          );
        }
        const script = cmd[1];
        ok(script.includes("ZREMRANGEBYSCORE"));
        ok(script.includes("PEXPIRE"));
        ok(script.includes("PTTL"));

        evictExpiredKeys();

        const key = cmd[3];
        ok(script.includes("redis.call('TIME')"));
        equal(key.includes(sellerAId), false);
        const nowMs = serverNowMs;
        const windowMs = Number(cmd[4]);
        const limit = Number(cmd[5]);
        const member = cmd[6];
        const cutoff = nowMs - windowMs;

        const existing = store.get(key) ?? {
          entries: [],
          expiresAtMs: null,
        };
        const active = existing.entries
          .filter((e) => e.score > cutoff)
          .sort((a, b) => a.score - b.score);

        if (active.length >= limit) {
          const expiresAtMs = existing.expiresAtMs ?? (nowMs + windowMs);
          store.set(key, { entries: active, expiresAtMs });
          const oldestTs = active[0]?.score ?? nowMs;
          const waitMs = Math.max(1, oldestTs + windowMs - nowMs);
          const retrySec = Math.max(1, Math.ceil(waitMs / 1000));
          return new Response(JSON.stringify({ result: [0, retrySec] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        active.push({ score: nowMs, member });
        active.sort((a, b) => a.score - b.score);
        store.set(key, {
          entries: active,
          expiresAtMs: nowMs + windowMs,
        });
        const firstTs = active[0].score;
        return new Response(
          JSON.stringify({
            result: [1, limit - active.length, firstTs + windowMs],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
    );

    try {
      const baseUrl = `http://127.0.0.1:${server.addr.port}`;
      const instances = [0, 1, 2].map(() =>
        createRedisRestQuotaStore({
          restUrl: baseUrl,
          restToken: expectedToken,
          allowHttpLoopback: true,
          timeoutMs: 80,
        })
      );

      // 1. Concurrent 20-request burst across 3 Edge instances for media_upload (limit 10)
      const burst = await Promise.all(
        Array.from(
          { length: 20 },
          (_, idx) =>
            instances[idx % 3].consume(
              "media_upload",
              sellerAId,
              serverNowMs + idx * 120_000,
            ),
        ),
      );
      const allowedCount = burst.filter((d) => d.allowed).length;
      const deniedCount = burst.filter((d) => !d.allowed).length;
      equal(allowedCount, 10);
      equal(deniedCount, 10);
      equal(store.size, 1);

      // 2. Advance clock by 40s (entries still active, TTL still valid) -> still rate-limited with Retry-After = 20s
      serverNowMs += 40_000;
      const midWindow = await instances[1].consume(
        "media_upload",
        sellerAId,
        serverNowMs,
      );
      deepEqual(midWindow, { allowed: false, retryAfterSeconds: 20 });

      // 3. Advance clock past 60s TTL -> key is evicted by PEXPIRE and fresh request gets remaining = 9
      serverNowMs += 20_001;
      evictExpiredKeys();
      equal(store.size, 0);
      const afterTtl = await instances[2].consume(
        "media_upload",
        sellerAId,
        serverNowMs,
      );
      equal(afterTtl.allowed, true);
      if (afterTtl.allowed) {
        equal(afterTtl.remaining, 9);
      }

      // 4. Wrong token (401), HTTP 500, Redis error payload, and timeout all fail closed with 503 SERVICE_UNAVAILABLE
      const badAuthInstance = createRedisRestQuotaStore({
        restUrl: baseUrl,
        restToken: "wrong-token",
        allowHttpLoopback: true,
      });
      for (
        const fn of [
          () =>
            enforceQuota(badAuthInstance, "ai_chat", sellerAId, serverNowMs),
          async () => {
            mode = "http500";
            await enforceQuota(instances[0], "ai_chat", sellerAId, serverNowMs);
          },
          async () => {
            mode = "redis_error";
            await enforceQuota(instances[0], "ai_chat", sellerAId, serverNowMs);
          },
          async () => {
            mode = "slow";
            await enforceQuota(instances[0], "ai_chat", sellerAId, serverNowMs);
          },
        ]
      ) {
        let code = "";
        try {
          await fn();
        } catch (err) {
          code = (err as { code?: string }).code ?? "";
        }
        equal(code, "SERVICE_UNAVAILABLE");
      }
    } finally {
      ac.abort();
      await server.finished;
    }
  },
});
