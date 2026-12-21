import { deepEqual, equal, ok } from "node:assert/strict";
import postgres from "postgres";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  createPublicGateway,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import { ids, requireActor, signedHeaders } from "../fixtures/sprint1_auth.ts";

const jacket = "40000000-0000-4000-8000-000000000010";
const shirt = "40000000-0000-4000-8000-000000000001";
const hiddenProduct = "40000000-0000-4000-8000-000000000005";
const buyerOrder = "d0000000-0000-4000-8000-000000000005";
const secondOrder = "d0000000-0000-4000-8000-000000000004";
const confirmedOrder = "d0000000-0000-4000-8000-000000000006";
const sellerOfJacket = "10000000-0000-4000-8000-000000000003";
const runtimeVar = "SMARTSHOP_REVIEW_RUNTIME_URL";
const observerVar = "SMARTSHOP_REVIEW_OBSERVER_URL";
const hasLocalDb = [runtimeVar, observerVar].every((variable) =>
  Deno.permissions.querySync({ name: "env", variable }).state === "granted" &&
  Deno.env.get(variable)
);

function connection(variable: string) {
  const url = new URL(Deno.env.get(variable)!);
  equal(url.hostname, "127.0.0.1");
  equal(url.pathname, "/smartshop_catalog_test");
  return postgres(url.href, {
    max: 4,
    ssl: false,
    fetch_types: false,
    prepare: false,
  });
}

type Gateway = (request: Request) => Promise<Response>;
async function call(
  handler: Gateway,
  path: string,
  method = "GET",
  actor?: Headers,
  body?: unknown,
) {
  const headers = new Headers(actor);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  const res = await handler(
    new Request("https://edge.fixture.invalid" + path, {
      headers,
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  return {
    status: res.status,
    headers: res.headers,
    payload: await res.json(),
  };
}

Deno.test({
  name:
    "Sprint 17A live reviews: ownership, duplicate race, scoped cursors, aggregate and atomic hide",
  ignore: !hasLocalDb,
  fn: async () => {
    const pool = connection(runtimeVar);
    const observer = connection(observerVar);
    try {
      const [{ count }] =
        await observer`select count(*)::int as count from app.product_reviews`;
      equal(count, 0, "Use only a fresh disposable fixture database");
      await observer`update app.orders set status='delivered' where id=${secondOrder}::uuid`;
      const cursor = await createCatalogCursor(
        crypto.getRandomValues(new Uint8Array(32)),
      );
      const publicGateway = createPublicGateway({
        pool,
        cursor,
        allowedOrigins: [],
      });
      const privateGateway = createPrivateGateway({
        pool,
        cursor,
        allowedOrigins: [],
        authenticate: requireActor,
        quoteSigner: await createQuoteSigner(
          crypto.getRandomValues(new Uint8Array(32)),
        ),
      });
      const [buyer, secondBuyer, seller, admin] = await Promise.all([
        signedHeaders({ sub: ids.buyerB, app_metadata: { role: "admin" } }),
        signedHeaders({ sub: ids.buyerA }),
        signedHeaders({ sub: sellerOfJacket }),
        signedHeaders({ sub: ids.admin }),
      ]);
      const reviews = `/products/${jacket}/reviews`;
      const input = { order_id: buyerOrder, stars: 3, body: "First purchase" };
      const create = (
        actor: Headers | undefined,
        body: unknown = input,
        path = reviews,
      ) => call(privateGateway, path, "POST", actor, body);

      equal((await create(undefined)).status, 401);
      const nonOwner = await create(seller);
      equal(nonOwner.status, 404);
      const unconfirmed = await create(buyer, {
        ...input,
        order_id: confirmedOrder,
      }, `/products/${shirt}/reviews`);
      equal(unconfirmed.status, 422);
      equal(unconfirmed.payload.error.code, "REVIEW_NOT_ELIGIBLE");
      equal(
        (await create(buyer, { ...input, order_id: secondOrder })).status,
        404,
      );
      equal((await create(buyer, { ...input, stars: 1.1 })).status, 400);
      equal(
        (await create(buyer, { ...input, body: "\u00a0\u3000" })).status,
        400,
      );
      equal((await create(buyer, { ...input, body: "a\0b" })).status, 400);
      equal(
        (await create(buyer, { ...input, buyer_id: ids.buyerA })).status,
        400,
      );
      equal(
        (await call(publicGateway, `/products/${hiddenProduct}/reviews`))
          .status,
        404,
      );

      const twoAttempts = await Promise.all([create(buyer), create(buyer)]);
      deepEqual(twoAttempts.map(({ status }) => status).sort(), [201, 409]);
      const created = twoAttempts.find(({ status }) =>
        status === 201
      )!.payload.data;
      equal(
        twoAttempts.find(({ status }) => status === 409)!.payload.error.code,
        "REVIEW_ALREADY_EXISTS",
      );
      deepEqual(Object.keys(created).sort(), [
        "body",
        "created_at",
        "id",
        "stars",
      ]);
      equal(
        (await create(secondBuyer, {
          ...input,
          order_id: secondOrder,
          stars: 4,
        })).status,
        201,
      );

      const first = await call(publicGateway, reviews + "?limit=1");
      equal(first.status, 200);
      equal(first.headers.get("cache-control"), "no-store");
      deepEqual(first.payload.data.summary, { count: 2, average_rating: 3.5 });
      equal(first.payload.data.items.length, 1);
      const next = first.payload.data.next_cursor;
      ok(typeof next === "string" && next);
      const withCursor = "?limit=1&cursor=" + encodeURIComponent(next);
      const second = await call(publicGateway, reviews + withCursor);
      equal(second.status, 200);
      equal(second.payload.data.items.length, 1);
      equal(second.payload.data.next_cursor, null);
      ok(first.payload.data.items[0].id !== second.payload.data.items[0].id);
      deepEqual(second.payload.data.summary, first.payload.data.summary);
      equal(
        (await call(publicGateway, `/products/${shirt}/reviews` + withCursor))
          .status,
        400,
      );
      equal(
        (await call(
          privateGateway,
          "/admin/reviews" + withCursor,
          "GET",
          admin,
        )).status,
        400,
      );
      equal(
        (await call(privateGateway, "/admin/reviews", "GET", buyer)).status,
        403,
      );
      const queue = await call(
        privateGateway,
        "/admin/reviews?limit=1",
        "GET",
        admin,
      );
      equal(queue.status, 200);
      const adminCursor = queue.payload.data.next_cursor;
      ok(adminCursor);
      equal(
        (await call(
          privateGateway,
          "/admin/reviews?visibility=hidden&cursor=" +
            encodeURIComponent(adminCursor),
          "GET",
          admin,
        )).status,
        400,
      );

      const patch = `/admin/reviews/${created.id}/visibility`;
      equal(
        (await call(privateGateway, patch, "PATCH", buyer, { visible: false }))
          .status,
        403,
      );
      equal(
        (await call(privateGateway, patch, "PATCH", admin, { visible: true }))
          .status,
        400,
      );
      const [a, b] = await Promise.all([
        call(privateGateway, patch, "PATCH", admin, { visible: false }),
        call(privateGateway, patch, "PATCH", admin, { visible: false }),
      ]);
      equal(a.status, 200);
      equal(b.status, 200);
      deepEqual(a.payload.data, b.payload.data);
      const [audit] = await observer`
        select count(*)::int as count from app.audit_logs
        where action='hide_content' and target_type='product_review' and target_id=${created.id}::uuid
          and actor_id=${ids.admin}::uuid
      `;
      equal(audit.count, 1);
      const visible = await call(publicGateway, reviews);
      deepEqual(visible.payload.data.summary, { count: 1, average_rating: 4 });
      equal(visible.payload.data.items.length, 1);
      ok(visible.payload.data.items.every(({ id }: { id: string }) =>
        id !== created.id
      ));
      equal((await create(buyer)).status, 409);
    } finally {
      await Promise.all([pool.end(), observer.end()]);
    }
  },
});
