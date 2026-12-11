import { deepEqual, equal, ok } from "node:assert/strict";
import postgres from "postgres";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import { createOrdersRouter } from "../../functions/_shared/orders.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";

const dsnName = "SMARTSHOP_ORDERS_ACCESS_DB_URL";
const sealedDsnName = "SMARTSHOP_ORDERS_SEALED_DB_URL";
const observerDsnName = "SMARTSHOP_ORDERS_OBSERVER_DB_URL";
const allowedOrigins = ["https://app.smartshop.test"];

const ids = {
  sellerA: authIds.buyerA,
  buyerB: authIds.buyerB,
  sellerB: "10000000-0000-4000-8000-000000000003",
  admin: authIds.admin,
  roleless: "30000000-0000-4000-8000-000000000002",
  shop1: "20000000-0000-4000-8000-000000000001",
  shop3: "20000000-0000-4000-8000-000000000003",
};

const orderId = (n: number) =>
  `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const product = (n: number) =>
  `40000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const authenticate = requireActor;
const cursor = await createCatalogCursor(
  crypto.getRandomValues(new Uint8Array(32)),
);

const sellerA = await signedHeaders({ sub: ids.sellerA });
const buyerB = await signedHeaders({
  sub: ids.buyerB,
  app_metadata: { role: "seller" },
}); // forged metadata role ignored!
const sellerB = await signedHeaders({ sub: ids.sellerB });
const admin = await signedHeaders({ sub: ids.admin });
const roleless = await signedHeaders({ sub: ids.roleless });

type Pool = ReturnType<typeof postgres>;
type Route = ReturnType<typeof createOrdersRouter>;

function openPool(url: string) {
  return postgres(url, {
    max: 1,
    ssl: false,
    fetch_types: false,
    prepare: false,
    onnotice: () => {},
  });
}

function route(pool: Pool): Route {
  return createOrdersRouter({
    pool,
    authenticate,
    cursor,
    allowedOrigins,
    maxBodyBytes: 65536,
  });
}

async function call(
  router: Route,
  method: "GET" | "PATCH",
  path: string,
  headers: Headers,
  expectedStatus: number,
  body?: unknown,
) {
  const reqHeaders = new Headers(headers);
  if (body !== undefined) reqHeaders.set("Content-Type", "application/json");
  const res = await router(
    new Request(`https://fixture.invalid${path}`, {
      method,
      headers: reqHeaders,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),
  );
  const payload = await res.json();
  equal(
    res.status,
    expectedStatus,
    `${method} ${path} expected ${expectedStatus}, got ${res.status}: ${
      JSON.stringify(payload)
    }`,
  );
  return payload;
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

Deno.test("Orders JWT fixture: missing or forged bearer tokens fail before DB access", async () => {
  let touched = false;
  const unreachable = {
    begin() {
      touched = true;
      return Promise.reject(new Error("DB must not be touched"));
    },
  } as unknown as Pool;
  const router = createOrdersRouter({
    pool: unreachable,
    authenticate,
    cursor,
    allowedOrigins,
    maxBodyBytes: 65536,
  });

  for (
    const [method, path, body] of [
      ["GET", "/orders", undefined],
      ["GET", `/orders/${orderId(1)}`, undefined],
      ["PATCH", `/orders/${orderId(1)}/cancel`, undefined],
      ["GET", "/seller/orders", undefined],
      ["GET", `/seller/orders/${orderId(1)}`, undefined],
      ["PATCH", `/seller/orders/${orderId(1)}`, { status: "confirmed" }],
    ] as const
  ) {
    equal(
      (await call(router, method, path, new Headers(), 401, body)).error.code,
      "UNAUTHENTICATED",
    );
    equal(
      (await call(
        router,
        method,
        path,
        new Headers({ Authorization: "Bearer forged.jwt.token" }),
        401,
        body,
      )).error.code,
      "UNAUTHENTICATED",
    );
  }
  equal(touched, false);
});

dbTest(
  sealedDsnName,
  "Orders sealed baseline: routes fail closed before Orders migration",
  async (pool) => {
    const router = route(pool);
    // Buyer routes authorize via cart_has_buyer_access (exists in #8) then fail on missing list/cancel (#11).
    equal(
      (await call(router, "GET", "/orders", buyerB, 503)).error.code,
      "SERVICE_UNAVAILABLE",
    );
    equal(
      (await call(router, "PATCH", `/orders/${orderId(1)}/cancel`, buyerB, 503))
        .error.code,
      "SERVICE_UNAVAILABLE",
    );
    // Seller routes fail on missing seller_has_shop_access (#11).
    equal(
      (await call(router, "GET", "/seller/orders", sellerA, 503)).error.code,
      "SERVICE_UNAVAILABLE",
    );
    equal(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(1)}`,
        sellerA,
        503,
        {
          status: "confirmed",
        },
      )).error.code,
      "SERVICE_UNAVAILABLE",
    );
  },
);

dbTest(
  dsnName,
  "TC-AUTH-07 & R07 Option A: Buyer/Seller scoping, cross-shop denial, Seller-as-Buyer isolation, lifecycle & cursor safety",
  async (pool) => {
    const router = route(pool);

    // 1. Admin & Roleless denied on both Buyer and Seller order routes (403).
    for (const actorHdr of [admin, roleless]) {
      equal(
        (await call(router, "GET", "/orders", actorHdr, 403)).error.code,
        "FORBIDDEN",
      );
      equal(
        (await call(router, "GET", "/seller/orders", actorHdr, 403)).error.code,
        "FORBIDDEN",
      );
    }

    // 2. Customer-only Buyer B (even with forged JWT metadata role='seller') denied on Seller routes (403).
    equal(
      (await call(router, "GET", "/seller/orders", buyerB, 403)).error.code,
      "FORBIDDEN",
    );
    equal(
      (await call(router, "GET", `/seller/orders/${orderId(1)}`, buyerB, 403))
        .error.code,
      "FORBIDDEN",
    );
    equal(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(1)}`,
        buyerB,
        403,
        {
          status: "confirmed",
        },
      )).error.code,
      "FORBIDDEN",
    );

    // 3. Buyer B keyset pagination across 5 orders (6, 5, 3, 2, 1) and NO shipping in list.
    const page1 = await call(router, "GET", "/orders?limit=2", buyerB, 200);
    deepEqual(
      page1.data.items.map((o: { id: string }) => o.id),
      [orderId(6), orderId(5)],
    );
    ok(page1.data.next_cursor);
    for (const item of page1.data.items) {
      equal(Object.hasOwn(item, "shipping"), false);
      equal(Object.hasOwn(item, "sort_value"), false);
      equal(item.currency, "VND");
    }

    const page2 = await call(
      router,
      "GET",
      `/orders?limit=2&cursor=${encodeURIComponent(page1.data.next_cursor)}`,
      buyerB,
      200,
    );
    deepEqual(
      page2.data.items.map((o: { id: string }) => o.id),
      [orderId(3), orderId(2)],
    );
    ok(page2.data.next_cursor);

    const page3 = await call(
      router,
      "GET",
      `/orders?limit=2&cursor=${encodeURIComponent(page2.data.next_cursor)}`,
      buyerB,
      200,
    );
    deepEqual(
      page3.data.items.map((o: { id: string }) => o.id),
      [orderId(1)],
    );
    equal(page3.data.next_cursor, null);

    // Cross-status and cross-role cursor replay rejected with 400 VALIDATION_ERROR.
    equal(
      (await call(
        router,
        "GET",
        `/orders?status=pending&cursor=${
          encodeURIComponent(page1.data.next_cursor)
        }`,
        buyerB,
        400,
      )).error.code,
      "VALIDATION_ERROR",
    );
    equal(
      (await call(
        router,
        "GET",
        `/seller/orders?cursor=${encodeURIComponent(page1.data.next_cursor)}`,
        sellerA,
        400,
      )).error.code,
      "VALIDATION_ERROR",
    );

    // 4. Buyer B detail sees full shipping; cross-owner order returns 404; non-pending cancel returns 409.
    const detailB6 = await call(
      router,
      "GET",
      `/orders/${orderId(6)}`,
      buyerB,
      200,
    );
    deepEqual(detailB6.data.shipping, {
      recipient_name: "Buyer B Order 6",
      recipient_phone: "+84900000106",
      address_text: "106 Dong Khoi, Q1, TP HCM",
    });
    equal(detailB6.data.items.length, 1);

    equal(
      (await call(router, "GET", `/orders/${orderId(4)}`, buyerB, 404)).error
        .code,
      "NOT_FOUND",
    );
    equal(
      (await call(router, "PATCH", `/orders/${orderId(4)}/cancel`, buyerB, 404))
        .error.code,
      "NOT_FOUND",
    );
    equal(
      (await call(router, "PATCH", `/orders/${orderId(6)}/cancel`, buyerB, 409))
        .error.code,
      "ORDER_STATE_CONFLICT",
    );
    equal(
      (await call(router, "PATCH", `/orders/${orderId(5)}/cancel`, buyerB, 409))
        .error.code,
      "ORDER_STATE_CONFLICT",
    );

    // 5. TC-AUTH-07: Seller A buys from Shop 3 (Order 4) AND owns Shop 1 (Orders 1, 2, 3, 6).
    const sellerABuyerList = await call(router, "GET", "/orders", sellerA, 200);
    deepEqual(
      sellerABuyerList.data.items.map((o: { id: string }) => o.id),
      [orderId(4)],
    );
    const sellerABuyerDetail = await call(
      router,
      "GET",
      `/orders/${orderId(4)}`,
      sellerA,
      200,
    );
    deepEqual(sellerABuyerDetail.data.shipping, {
      recipient_name: "Seller A As Buyer",
      recipient_phone: "+84900000104",
      address_text: "104 Nguyen Hue, Q1, TP HCM",
    });

    const sellerAShopList = await call(
      router,
      "GET",
      "/seller/orders",
      sellerA,
      200,
    );
    deepEqual(
      sellerAShopList.data.items.map((o: { id: string }) => o.id),
      [orderId(6), orderId(3), orderId(2), orderId(1)],
    );
    for (const item of sellerAShopList.data.items) {
      equal(Object.hasOwn(item, "shipping"), false);
      equal(item.shop_id, ids.shop1);
    }

    // Seller A cannot read or advance Shop 3 orders (Order 4 even as buyer, Order 5 as foreign shop).
    equal(
      (await call(router, "GET", `/seller/orders/${orderId(4)}`, sellerA, 404))
        .error.code,
      "NOT_FOUND",
    );
    equal(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(4)}`,
        sellerA,
        404,
        {
          status: "confirmed",
        },
      )).error.code,
      "NOT_FOUND",
    );
    equal(
      (await call(router, "GET", `/seller/orders/${orderId(5)}`, sellerA, 404))
        .error.code,
      "NOT_FOUND",
    );

    // Seller A reading own confirmed Order 6 sees shipping snapshot (R07 Option A).
    const sellerADetail6 = await call(
      router,
      "GET",
      `/seller/orders/${orderId(6)}`,
      sellerA,
      200,
    );
    deepEqual(sellerADetail6.data.shipping, {
      recipient_name: "Buyer B Order 6",
      recipient_phone: "+84900000106",
      address_text: "106 Dong Khoi, Q1, TP HCM",
    });

    // 6. Seller B full lifecycle & R07 Option A verification on Shop 3 Order 4 + Order 5.
    const sBDelivered5 = await call(
      router,
      "GET",
      `/seller/orders/${orderId(5)}`,
      sellerB,
      200,
    );
    equal(sBDelivered5.data.status, "delivered");
    equal(sBDelivered5.data.shipping, null);

    // Order 4 starts pending -> shipping MUST be null (R07 Option A).
    const sBPending4 = await call(
      router,
      "GET",
      `/seller/orders/${orderId(4)}`,
      sellerB,
      200,
    );
    equal(sBPending4.data.status, "pending");
    equal(sBPending4.data.shipping, null);

    // Skipping steps rejected with 409 ORDER_STATE_CONFLICT.
    equal(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(4)}`,
        sellerB,
        409,
        {
          status: "shipping",
        },
      )).error.code,
      "ORDER_STATE_CONFLICT",
    );
    equal(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(4)}`,
        sellerB,
        409,
        {
          status: "delivered",
        },
      )).error.code,
      "ORDER_STATE_CONFLICT",
    );

    // pending -> confirmed: shipping becomes visible!
    deepEqual(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(4)}`,
        sellerB,
        200,
        {
          status: "confirmed",
        },
      )).data,
      { order_id: orderId(4), status: "confirmed" },
    );
    const sBConfirmed4 = await call(
      router,
      "GET",
      `/seller/orders/${orderId(4)}`,
      sellerB,
      200,
    );
    deepEqual(sBConfirmed4.data.shipping, {
      recipient_name: "Seller A As Buyer",
      recipient_phone: "+84900000104",
      address_text: "104 Nguyen Hue, Q1, TP HCM",
    });

    // confirmed -> shipping: shipping stays visible!
    deepEqual(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(4)}`,
        sellerB,
        200,
        {
          status: "shipping",
        },
      )).data,
      { order_id: orderId(4), status: "shipping" },
    );
    const sBShipping4 = await call(
      router,
      "GET",
      `/seller/orders/${orderId(4)}`,
      sellerB,
      200,
    );
    deepEqual(sBShipping4.data.shipping, {
      recipient_name: "Seller A As Buyer",
      recipient_phone: "+84900000104",
      address_text: "104 Nguyen Hue, Q1, TP HCM",
    });

    // Backward transition rejected with 409.
    equal(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(4)}`,
        sellerB,
        409,
        {
          status: "confirmed",
        },
      )).error.code,
      "ORDER_STATE_CONFLICT",
    );

    // shipping -> delivered: shipping becomes null again (R07 Option A)!
    deepEqual(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(4)}`,
        sellerB,
        200,
        {
          status: "delivered",
        },
      )).data,
      { order_id: orderId(4), status: "delivered" },
    );
    const sBDelivered4 = await call(
      router,
      "GET",
      `/seller/orders/${orderId(4)}`,
      sellerB,
      200,
    );
    equal(sBDelivered4.data.shipping, null);

    // Idempotent repeat at target status returns 200.
    deepEqual(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(4)}`,
        sellerB,
        200,
        {
          status: "delivered",
        },
      )).data,
      { order_id: orderId(4), status: "delivered" },
    );
  },
);

dbTest(
  dsnName,
  "TC-ORDER-04: Buyer cancel restores stock on hidden, moderated & active SKUs atomically and repeats idempotently",
  async (pool, _other, observer) => {
    ok(observer);
    const router = route(pool);

    const stockOf = async (pId: string) => {
      const [row] =
        await observer`select stock_quantity from app.products where id = ${pId}::uuid`;
      return Number(row.stock_quantity);
    };

    const s5Before = await stockOf(product(5)); // hidden
    const s6Before = await stockOf(product(6)); // moderation_hidden_at IS NOT NULL
    const s11Before = await stockOf(product(11)); // active

    // Cancel Order 1 (contains p5 qty=2, p6 qty=1, p11 qty=2).
    const first = await call(
      router,
      "PATCH",
      `/orders/${orderId(1)}/cancel`,
      buyerB,
      200,
    );
    deepEqual(first.data, { order_id: orderId(1), status: "cancelled" });

    equal(await stockOf(product(5)), s5Before + 2);
    equal(await stockOf(product(6)), s6Before + 1);
    equal(await stockOf(product(11)), s11Before + 2);

    // Repeat cancel -> 200 idempotent, ZERO extra stock added!
    const repeat = await call(
      router,
      "PATCH",
      `/orders/${orderId(1)}/cancel`,
      buyerB,
      200,
    );
    deepEqual(repeat.data, { order_id: orderId(1), status: "cancelled" });
    equal(await stockOf(product(5)), s5Before + 2);
    equal(await stockOf(product(6)), s6Before + 1);
    equal(await stockOf(product(11)), s11Before + 2);

    // Seller A sees cancelled Order 1 with shipping=null and cannot advance it (409).
    const sellerCancelled = await call(
      router,
      "GET",
      `/seller/orders/${orderId(1)}`,
      sellerA,
      200,
    );
    equal(sellerCancelled.data.status, "cancelled");
    equal(sellerCancelled.data.shipping, null);

    equal(
      (await call(
        router,
        "PATCH",
        `/seller/orders/${orderId(1)}`,
        sellerA,
        409,
        {
          status: "confirmed",
        },
      )).error.code,
      "ORDER_STATE_CONFLICT",
    );
  },
);

dbTest(
  dsnName,
  "DB-CONC-03: two connections race Buyer cancel vs Seller confirm -> exactly 1 wins, stock consistent",
  async (pool, other, observer) => {
    ok(observer);
    const routerBuyer = route(pool);
    const routerSeller = route(other);

    const [p1Before] =
      await observer`select stock_quantity from app.products where id = ${
        product(1)
      }::uuid`;
    const stockBefore = Number(p1Before.stock_quantity);

    const [buyerRes, sellerRes] = await Promise.all([
      routerBuyer(
        new Request(`https://fixture.invalid/orders/${orderId(2)}/cancel`, {
          method: "PATCH",
          headers: buyerB,
        }),
      ).then(async (r) => ({ status: r.status, body: await r.json() })),
      routerSeller(
        new Request(`https://fixture.invalid/seller/orders/${orderId(2)}`, {
          method: "PATCH",
          headers: new Headers({
            Authorization: sellerA.get("Authorization")!,
            "Content-Type": "application/json",
          }),
          body: JSON.stringify({ status: "confirmed" }),
        }),
      ).then(async (r) => ({ status: r.status, body: await r.json() })),
    ]);

    deepEqual([buyerRes.status, sellerRes.status].sort(), [200, 409]);
    const loser = buyerRes.status === 409 ? buyerRes : sellerRes;
    equal(loser.body.error.code, "ORDER_STATE_CONFLICT");

    const [finalOrder] =
      await observer`select status from app.orders where id = ${
        orderId(2)
      }::uuid`;
    const [p1After] =
      await observer`select stock_quantity from app.products where id = ${
        product(1)
      }::uuid`;

    if (buyerRes.status === 200) {
      equal(finalOrder.status, "cancelled");
      equal(Number(p1After.stock_quantity), stockBefore + 1);
    } else {
      equal(finalOrder.status, "confirmed");
      equal(Number(p1After.stock_quantity), stockBefore);
    }
  },
);

dbTest(
  dsnName,
  "DB-CONC-04 & DB-CONC-05: concurrent Buyer cancel restocks exactly once; concurrent Seller advance is idempotent",
  async (pool, other, observer) => {
    ok(observer);
    const router1 = route(pool);
    const router2 = route(other);

    // DB-CONC-04: Two concurrent cancels on Order 3 (product 11 qty=1).
    const [p11Before] =
      await observer`select stock_quantity from app.products where id = ${
        product(11)
      }::uuid`;
    const stockBefore = Number(p11Before.stock_quantity);

    const [c1, c2] = await Promise.all([
      call(router1, "PATCH", `/orders/${orderId(3)}/cancel`, buyerB, 200),
      call(router2, "PATCH", `/orders/${orderId(3)}/cancel`, buyerB, 200),
    ]);
    deepEqual(c1.data, { order_id: orderId(3), status: "cancelled" });
    deepEqual(c2.data, { order_id: orderId(3), status: "cancelled" });

    const [p11After] =
      await observer`select stock_quantity from app.products where id = ${
        product(11)
      }::uuid`;
    equal(Number(p11After.stock_quantity), stockBefore + 1);

    // DB-CONC-05: Two concurrent Seller advances confirmed -> shipping on Order 6.
    const [s1, s2] = await Promise.all([
      call(router1, "PATCH", `/seller/orders/${orderId(6)}`, sellerA, 200, {
        status: "shipping",
      }),
      call(router2, "PATCH", `/seller/orders/${orderId(6)}`, sellerA, 200, {
        status: "shipping",
      }),
    ]);
    deepEqual(s1.data, { order_id: orderId(6), status: "shipping" });
    deepEqual(s2.data, { order_id: orderId(6), status: "shipping" });
  },
);
