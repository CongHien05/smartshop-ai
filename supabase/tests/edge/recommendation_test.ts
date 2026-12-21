import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import postgres from "postgres";
import {
  fitCatalog,
  rankCatalog,
} from "../../functions/_shared/recommendation_model.ts";
import { createPrivateGateway } from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import { createMemoryQuotaStore } from "../../functions/_shared/video_quota.ts";
import { ids, requireActor, signedHeaders } from "../fixtures/sprint1_auth.ts";
import fixture from "../fixtures/recommendation_catalog.json" with {
  type: "json",
};
import artifact from "../fixtures/recommendation_model.json" with {
  type: "json",
};

Deno.test("Danh mục UUID, dấu tiếng Việt và tệp xuất tái lập", async () => {
  deepEqual(await fitCatalog([...fixture].reverse()), artifact);
  await rejects(() => fitCatalog([{ ...fixture[0], id: "uci352:12345" }]));
  await rejects(() => fitCatalog([fixture[0], fixture[0]]));
  ok(
    artifact.vectors[fixture[0].id as keyof typeof artifact.vectors].some((
      [t],
    ) => t === "áo cotton" || t === "áo"),
  );
});
Deno.test("Ngữ cảnh, lịch sử đúng chủ và dự phòng đúng nguồn", async () => {
  const model = await fitCatalog(fixture);
  const p = fixture.map((r) => r.id);
  const context = rankCatalog(p, model, [], p[0]);
  equal(context.personalized, false);
  equal(context.ids[0], p[1]);
  const history = rankCatalog(p, model, [p[0]]);
  equal(history.personalized, true);
  equal(history.strategy, "content");
  equal(history.ids[0], p[1]);
  const pop = {
    source: "smartshop-delivered-orders" as const,
    catalog_version: artifact.catalog_version,
    version: "fixture-aggregate",
    expires_at: "2027-01-01",
    counts: { [p[2]]: 4 },
  };
  equal(rankCatalog(p, model, [], undefined, pop, 0).ids[0], p[2]);
  equal(rankCatalog(p, model, [], undefined, pop, 0).strategy, "popularity");
  equal(
    rankCatalog(
      p,
      model,
      [],
      undefined,
      { ...pop, catalog_version: "other" },
      0,
    ).strategy,
    "recent",
  );
  equal(
    rankCatalog(p, model, [], undefined, pop, Date.UTC(2028, 0, 1)).strategy,
    "recent",
  );
  deepEqual(rankCatalog([], model, []).ids, []);
});

Deno.test("Giới hạn kích thước và chi phí danh mục fixture", async () => {
  const rows = Array.from(
    { length: 256 },
    (_, i) => ({
      ...fixture[i % 3],
      id: "40000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
      description: "Sản phẩm thử nghiệm tiếng Việt ".repeat(48),
    }),
  );
  await rejects(() => fitCatalog([...rows, fixture[0]]));
  const start = performance.now();
  const model = await fitCatalog(rows);
  const ids = rows.map((r) => r.id);
  const result = rankCatalog(ids, model, ids.slice(0, 20));
  const elapsed = performance.now() - start;
  ok(
    result.ids.length > 0 &&
      result.ids.every((id) => !ids.slice(0, 20).includes(id)),
  );
  console.log(
    "Fixture 256 UUID · TF-IDF và xếp hạng (ms)",
    elapsed.toFixed(2),
    "· dung lượng JSON (byte)",
    new TextEncoder().encode(JSON.stringify(model)).length,
  );
});

const variable = "SMARTSHOP_RECOMMENDATION_DB_URL";
const enabled =
  Deno.permissions.querySync({ name: "env", variable }).state === "granted" &&
  !!Deno.env.get(variable);
Deno.test({
  name: "T016 PostgreSQL · HTTP, quyền chủ, danh mục, giá/tồn và hạn mức",
  ignore: !enabled,
  async fn() {
    function connect(key: string, role: string) {
      const url = new URL(Deno.env.get(key)!);
      if (
        url.hostname !== "127.0.0.1" ||
        url.pathname !== "/smartshop_catalog_test" || url.username !== role ||
        !url.port
      ) throw Error("Đích kiểm thử không hợp lệ");
      return postgres(url.href, {
        max: 1,
        ssl: false,
        prepare: false,
        fetch_types: false,
        onnotice: () => {},
      });
    }
    const pool = connect(variable, "app_runtime");
    const observer = connect(
      "SMARTSHOP_RECOMMENDATION_OBSERVER_URL",
      "pgsuper",
    );
    try {
      const secret = crypto.getRandomValues(new Uint8Array(32));
      const gateway = createPrivateGateway({
        pool,
        authenticate: requireActor,
        allowedOrigins: ["https://shop.fixture.invalid"],
        quota: createMemoryQuotaStore(),
        cursor: await createCatalogCursor(secret),
        quoteSigner: await createQuoteSigner(secret),
      });
      const buyer = await signedHeaders({ sub: ids.buyerB });
      const seller = await signedHeaders({ sub: ids.buyerA });
      const req = (headers: Headers, params = "") =>
        gateway(
          new Request("https://shop.fixture.invalid/recommendations" + params, {
            headers,
          }),
        );
      equal((await req(new Headers())).status, 401);
      equal(
        (await req(new Headers({ authorization: "Bearer invalid" }))).status,
        401,
      );
      equal((await req(await signedHeaders({ sub: ids.admin }))).status, 403);
      for (
        const q of [
          "?limit=0",
          "?limit=11",
          "?limit=1.5",
          "?limit=2&limit=2",
          "?context_product_id=bad",
          "?user_id=" + ids.buyerB,
        ]
      ) {
        equal((await req(buyer, q)).status, 400, q);
      }
      type Item = { id: string; price_amount: string; in_stock: boolean };
      const product = (n: number) =>
        "40000000-0000-4000-8000-" + String(n).padStart(12, "0");
      const get = async (h: Headers, q = "?limit=10") => {
        const res = await req(h, q);
        equal(res.status, 200);
        equal(res.headers.get("cache-control"), "no-store");
        const { data } = await res.json();
        equal(data.request_id, res.headers.get("x-request-id"));
        ok((data.items as Item[]).every((i) => i.in_stock));
        return data as {
          items: Item[];
          strategy: string;
          personalized: boolean;
          model_version: string | null;
        };
      };
      const warm = await get(buyer);
      equal(warm.personalized, true);
      equal(warm.strategy, "content");
      ok(!warm.items.some((i) => i.id === product(10)));
      const cold = await get(seller);
      equal(cold.personalized, false);
      equal(cold.strategy, "recent");
      ok(cold.items.some((i) => i.id === product(10)));
      for (const n of [2, 4, 5, 6, 7, 8, 9]) {
        ok(!cold.items.some((i) => i.id === product(n)), String(n));
      }
      const ctx = await get(
        seller,
        "?limit=1&context_product_id=" + product(1),
      );
      equal(ctx.strategy, "content");
      equal(ctx.items.length, 1);
      equal(ctx.personalized, false);
      await observer`update app.products set price_amount=731 where id=${
        product(1)
      }`;
      equal(
        (await get(seller)).items.find((i) => i.id === product(1))
          ?.price_amount,
        "731",
      );
      await observer`update app.products set stock_quantity=0 where id=${
        product(1)
      }`;
      ok(
        !(await get(seller)).items.some((i) => i.id === product(1)),
      );
      let hits = 1; // buyer đã gửi một yêu cầu hợp lệ
      for (; hits < 30; hits++) equal((await req(buyer)).status, 200);
      const limited = await req(buyer);
      equal(limited.status, 429);
      ok(limited.headers.get("retry-after"));
      equal((await req(seller)).status, 200);
      await observer`update app.products set stock_quantity=0`;
      const empty = await get(seller);
      deepEqual(empty.items, []);
      equal(empty.personalized, false);
      equal(empty.model_version, null);
    } finally {
      await pool.end();
      await observer.end();
    }
  },
});
