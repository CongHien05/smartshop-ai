import { equal, ok } from "node:assert/strict";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import { createPrivateGateway } from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import {
  createImageTokenSigner,
  createMemoryStorageAdapter,
} from "../../functions/_shared/storage.ts";
import {
  createRedisRestQuotaStore,
  type QuotaScope,
} from "../../functions/_shared/video_quota.ts";
import { createMemoryVideoStorageAdapter } from "../../functions/_shared/video_storage.ts";
import { ids, requireActor, signedHeaders } from "../fixtures/sprint1_auth.ts";
import { createMockVideoDb } from "./_video_test_helpers.ts";

const gate = "SMARTSHOP_Q3_TEST";
Deno.test({
  name:
    "Q3 isolated Upstash Test | two HTTP gateways, atomic quotas, expiry and injected outage",
  ignore: Deno.permissions.querySync({ name: "env", variable: gate }).state !==
      "granted" || Deno.env.get(gate) !== "approved",
  async fn() {
    const restUrl = Deno.env.get("SMARTSHOP_REDIS_REST_URL") ?? "";
    const restToken = Deno.env.get("SMARTSHOP_REDIS_REST_TOKEN") ?? "";
    ok(
      restUrl === "https://peaceful-kid-257946.upstash.io" &&
        restToken.trim(),
    );
    const keyPrefix = "smartshop:q3-test:" + crypto.randomUUID();
    const keys = new Map<QuotaScope, Set<string>>();
    const limits: Record<QuotaScope, number> = {
      media_upload: 10, ai_chat: 6, checkout_confirm: 30, recommendations: 30,
    };
    let fault = false, evals = 0, controls = 0;
    const observed: typeof fetch = (url, init) => {
      if (fault) throw new Error("Injected outage");
      const [cmd, script, n, key, window, limit] = JSON.parse(
        String(init?.body),
      );
      const scope = key.split(":")[3] as QuotaScope;
      ok(
        cmd === "EVAL" && n === "1" && script.includes("redis.call('TIME')") &&
          script.includes("PEXPIRE"),
      );
      ok(
        Object.hasOwn(limits, scope) && window === "60000" &&
          Number(limit) === limits[scope],
      );
      ok(
        key.startsWith(keyPrefix + ":" + scope + ":") &&
          /^[a-f0-9]{64}$/.test(key.split(":")[4]) &&
          key.split(":").length === 5,
      );
      ok(
        !String(init?.body).includes(ids.buyerA) &&
          !String(init?.body).includes(ids.buyerB),
      );
      if (!keys.has(scope)) keys.set(scope, new Set());
      keys.get(scope)!.add(key);
      evals++;
      return fetch(url, { ...init, redirect: "error" });
    };
    async function inspect(
      cmd: "TIME" | "PTTL" | "ZCARD" | "ZRANGE",
      key?: string,
    ) {
      ok(cmd === "TIME" ? !key : key?.startsWith(keyPrefix + ":"));
      controls++;
      try {
        const res = await fetch(restUrl, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
          headers: {
            Authorization: "Bearer " + restToken,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(
            cmd === "TIME"
              ? [cmd]
              : cmd === "ZRANGE"
              ? [cmd, key, 0, 0, "WITHSCORES"]
              : [cmd, key],
          ),
        });
        const payload = await res.json();
        ok(res.ok && !payload.error && payload.result != null);
        return payload.result;
      } catch {
        throw new Error("Redis inspection failed: " + cmd);
      }
    }
    const from = Number((await inspect("TIME"))[0]) * 1000;
    ok(Number.isSafeInteger(from) && from > 0);
    const rand = () => crypto.getRandomValues(new Uint8Array(32));
    const cursor = await createCatalogCursor(rand());
    const quoteSigner = await createQuoteSigner(rand());
    const imageTokenSigner = await createImageTokenSigner(rand());
    const product = crypto.randomUUID(), shop = crypto.randomUUID();
    const db = createMockVideoDb({
      buyers: [ids.buyerB],
      shops: [{ id: shop, sellerId: ids.buyerA, sellerActive: true }],
      products: [{
        id: product,
        shopId: shop,
        categoryId: crypto.randomUUID(),
        categoryActive: true,
        name: "Áo thun xanh",
        priceAmount: "250000",
        status: "active",
        moderationHidden: false,
        inStock: true,
        images: [{ id: crypto.randomUUID(), position: 0 }],
        createdAt: "2026-12-18T09:00:00.000000Z",
      }],
    });
    const cart = crypto.randomUUID(), order = crypto.randomUUID();
    const purchase = {
      cart_item_ids: [cart],
      address_id: crypto.randomUUID(),
      payment_method: "demo_cod",
    };
    let registered = 0, selections = 0;
    const checkoutPool = {
      begin<T>(
        work: (
          sql: (s: TemplateStringsArray) => Promise<unknown[]>,
        ) => Promise<T>,
      ) {
        return work((s) => {
          const sql = s.join("?");
          if (sql.includes("current_user = 'app_runtime'")) {
            return Promise.resolve([{ safe: true }]);
          }
          if (sql.includes("set_config('app.actor_id'")) {
            return Promise.resolve([]);
          }
          if (sql.includes("app.cart_has_buyer_access")) {
            return Promise.resolve([{ allowed: true }]);
          }
          if (sql.includes("app.quote_checkout")) {
            return Promise.resolve([{
              quote: {
                shop_id: shop,
                total_amount: "250000",
                items: [{
                  cart_item_id: cart,
                  product_id: product,
                  product_name: "Áo",
                  quantity: 1,
                  unit_price: "250000",
                }],
              },
            }]);
          }
          if (sql.includes("app.register_checkout")) {
            registered++;
            return Promise.resolve([{
              result: { action: "succeeded", order_id: order },
            }]);
          }
          throw new Error("Unexpected checkout operation");
        });
      },
    } as unknown as typeof db.pool;
    const servers = [0, 1].map(() => {
      const quota = createRedisRestQuotaStore({
        restUrl,
        restToken,
        keyPrefix,
        fetchImpl: observed,
      });
      const config = {
        authenticate: requireActor,
        cursor,
        quoteSigner,
        quota,
        allowedOrigins: ["https://app.smartshop.test"],
      };
      const checkout = createPrivateGateway({ ...config, pool: checkoutPool });
      const gateway = createPrivateGateway({
        ...config,
        pool: db.pool,
        imageTokenSigner,
        storage: createMemoryStorageAdapter(),
        videoStorage: createMemoryVideoStorageAdapter(),
        aiProvider: {
          selectProducts() {
            selections++;
            return Promise.resolve({
              status: "answered" as const,
              selected_product_ids: [product],
            });
          },
        },
      });
      return Deno.serve(
        { hostname: "127.0.0.1", port: 0, onListen: () => {} },
        (req) =>
          new URL(req.url).pathname.startsWith("/checkout")
            ? checkout(req)
            : gateway(req),
      );
    });
    try {
      const actor = await signedHeaders(),
        other = await signedHeaders({ sub: ids.buyerB });
      const idem = crypto.randomUUID();
      const post = async (
        i: number,
        path: string,
        body: unknown,
        auth = actor,
      ) => {
        const headers = new Headers(auth);
        headers.set("content-type", "application/json");
        if (path === "/checkout") headers.set("Idempotency-Key", idem);
        const r = await fetch(
          "http://127.0.0.1:" + servers[i % 2].addr.port + path,
          { method: "POST", headers, body: JSON.stringify(body) },
        );
        const data = await r.json();
        return {
          status: r.status,
          data,
          retry: Number(r.headers.get("Retry-After")),
          cache: r.headers.get("Cache-Control"),
        };
      };
      const quote = await post(0, "/checkout/quote", purchase);
      equal(quote.status, 200);
      equal(evals, 0);
      const confirm = { ...purchase, quote_token: quote.data.data.quote_token };
      const ai = (i: number, auth = actor) =>
        post(i, "/ai/chat", { question: "Tìm áo thun xanh" }, auth);
      const media = (i: number) =>
        i % 2 === 0
          ? post(i, "/seller/videos/upload-session", {
            content_type: "video/mp4",
            size_bytes: 2048,
          })
          : post(i, "/seller/products/" + product + "/image-upload-session", {
            content_type: "image/jpeg",
            size_bytes: 1024,
          });
      const checkout = (i: number) => post(i, "/checkout", confirm);
      for (
        const [scope, call] of [["media_upload", media], ["ai_chat", ai], [
          "checkout_confirm",
          checkout,
        ]] as const
      ) {
        const limit = limits[scope];
        const responses = await Promise.all(
          Array.from({ length: limit + 1 }, (_, i) => call(i)),
        );
        const denied = responses.filter((r) => r.status === 429);
        console.log(
          scope,
          "HTTP",
          responses.map((r) => r.status).join(","),
          "retry_s",
          denied[0]?.retry,
        );
        equal(denied.length, 1);
        equal(
          responses.filter((r) =>
            r.status === (scope === "media_upload" ? 201 : 200)
          ).length,
          limit,
        );
        equal(denied[0].data.error.code, "RATE_LIMITED");
        equal(denied[0].cache, "no-store");
        ok(
          Number.isInteger(denied[0].retry) && denied[0].retry >= 1 &&
            denied[0].retry <= 60,
        );
        equal(keys.get(scope)?.size, 1);
        const key = [...keys.get(scope)!][0];
        equal(await inspect("ZCARD", key), limit);
        const ttl = await inspect("PTTL", key);
        ok(ttl > 0 && ttl <= 60000);
        const score = Number((await inspect("ZRANGE", key))[1]);
        ok(
          score >= from &&
            score < Number((await inspect("TIME"))[0]) * 1000 + 1000,
        );
        console.log(scope, "pttl_ms", ttl);
      }
      equal(registered, 30);
      equal(selections, 6);
      const first = [...keys.get("ai_chat")!][0];
      equal((await ai(1, other)).status, 200);
      equal(keys.get("ai_chat")?.size, 2);
      fault = true;
      for (const call of [ai, media, checkout]) {
        const res = await call(0);
        equal(res.status, 503);
        equal(res.data.error.code, "SERVICE_UNAVAILABLE");
      }
      equal(registered, 30);
      equal(selections, 7);
      fault = false;
      const wait = await inspect("PTTL", first);
      ok(wait > 0 && wait <= 60000);
      await new Promise((resolve) => setTimeout(resolve, wait + 600));
      equal(await inspect("PTTL", first), -2);
      equal((await ai(0)).status, 200);
      equal(await inspect("ZCARD", first), 1);
      equal(selections, 8);
      console.log({
        provider_mode: "live_upstash",
        evals,
        controls,
        ai: "mock",
        expired: true,
        recovered: true,
      });
    } finally {
      await Promise.all(servers.map((s) => s.shutdown()));
    }
  },
});
