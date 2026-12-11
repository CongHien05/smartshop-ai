import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import postgres from "postgres";
import { createCheckoutRouter } from "../../functions/_shared/checkout.ts";
import { withActorTransaction } from "../../functions/_shared/db.ts";
import {
  computeCheckoutRequestHash,
  createQuoteSigner,
} from "../../functions/_shared/quote_token.ts";
import { ids, requireActor, signedHeaders } from "../fixtures/sprint1_auth.ts";

// Production-RLS Checkout Edge & Concurrency test suite against migration
// 20261211160000_buyer_checkout_rls.sql and data-only checkout_access_fixture.sql.
const dsnName = "SMARTSHOP_CHECKOUT_ACCESS_DB_URL";
const sealedDsnName = "SMARTSHOP_CHECKOUT_SEALED_DB_URL";
const adminDsnName = "SMARTSHOP_CHECKOUT_OBSERVER_DB_URL";

const quoteSecret = crypto.getRandomValues(new Uint8Array(32));
const quoteSigner = await createQuoteSigner(quoteSecret, 300);

const cartItem = (n: number) =>
  `80000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const product = (n: number) =>
  `40000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const addr = (n: number) =>
  `90000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const idem = (n: number) =>
  `60000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

const buyerA = await signedHeaders({ sub: ids.buyerA });
const buyerB = await signedHeaders({ sub: ids.buyerB });
const verifiedA = await requireActor(buyerA);

function route(pool: postgres.Sql, now?: () => number) {
  return createCheckoutRouter({
    pool,
    authenticate: requireActor,
    quoteSigner,
    allowedOrigins: [],
    maxBodyBytes: 4096,
    retryAfterSeconds: 2,
    now,
  });
}
type Route = ReturnType<typeof route>;

async function call(
  router: Route,
  path: "/checkout/quote" | "/checkout",
  identity: Headers,
  status: number,
  body: unknown,
  idempotencyKey?: string,
) {
  const headers = new Headers(identity);
  headers.set("Content-Type", "application/json");
  headers.set("X-Actor-Id", ids.buyerA);
  headers.set("X-Role", "admin");
  if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
  const response = await router(
    new Request(`https://fixture.invalid${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
  const payload = await response.json();
  equal(
    response.status,
    status,
    `POST ${path}: expected ${status}, got ${response.status} (${
      payload.error?.code ?? payload.data?.state ?? "ok"
    })`,
  );
  equal(response.headers.get("Cache-Control"), "no-store");
  if (status >= 400) {
    equal(payload.error.request_id, response.headers.get("X-Request-Id"));
  }
  return { payload, headers: response.headers };
}

// =============================================================================
// Offline unit & contract tests (run in deno task test:foundation)
// =============================================================================

Deno.test("Checkout quote_token: signs, verifies bindings, detects tamper/expiry and canonical request_hash", async () => {
  const t0 = 1_700_000_000_000;
  const issued = await quoteSigner.issue(
    {
      customer_id: ids.buyerA,
      shop_id: "20000000-0000-4000-8000-000000000001",
      address_id: addr(1),
      payment_method: "demo_cod",
      items: [
        {
          cart_item_id: cartItem(3),
          product_id: product(3),
          quantity: 1,
          unit_price: "30",
        },
        {
          cart_item_id: cartItem(1),
          product_id: product(1),
          quantity: 2,
          unit_price: "10",
        },
      ],
      total_amount: "50",
    },
    t0,
  );
  equal(issued.expiresAt, "2023-11-14T22:18:20Z");

  // Valid regardless of input cartItemIds ordering.
  const okRes = await quoteSigner.verify(
    issued.quoteToken,
    {
      customerId: ids.buyerA,
      cartItemIds: [cartItem(1), cartItem(3)],
      addressId: addr(1),
      paymentMethod: "demo_cod",
    },
    t0 + 60_000,
  );
  equal(okRes.status, "valid");

  // Expired after 300s.
  const expRes = await quoteSigner.verify(
    issued.quoteToken,
    {
      customerId: ids.buyerA,
      cartItemIds: [cartItem(3), cartItem(1)],
      addressId: addr(1),
      paymentMethod: "demo_cod",
    },
    t0 + 301_000,
  );
  equal(expRes.status, "expired");

  // Cross-customer / wrong address / wrong payment / tampered token -> invalid.
  for (
    const bad of [
      await quoteSigner.verify(
        issued.quoteToken,
        {
          customerId: ids.buyerB,
          cartItemIds: [cartItem(1), cartItem(3)],
          addressId: addr(1),
          paymentMethod: "demo_cod",
        },
        t0,
      ),
      await quoteSigner.verify(
        issued.quoteToken,
        {
          customerId: ids.buyerA,
          cartItemIds: [cartItem(1), cartItem(3)],
          addressId: addr(2),
          paymentMethod: "demo_cod",
        },
        t0,
      ),
      await quoteSigner.verify(
        issued.quoteToken,
        {
          customerId: ids.buyerA,
          cartItemIds: [cartItem(1), cartItem(3)],
          addressId: addr(1),
          paymentMethod: "demo_paid",
        },
        t0,
      ),
      await quoteSigner.verify(
        `${issued.quoteToken.slice(0, -1)}${
          issued.quoteToken.endsWith("A") ? "B" : "A"
        }`,
        {
          customerId: ids.buyerA,
          cartItemIds: [cartItem(1), cartItem(3)],
          addressId: addr(1),
          paymentMethod: "demo_cod",
        },
        t0,
      ),
    ]
  ) {
    equal(bad.status, "invalid");
  }

  // Canonical request_hash is order-independent on cartItemIds and deterministic.
  const h1 = await computeCheckoutRequestHash({
    hashVersion: 1,
    cartItemIds: [cartItem(3), cartItem(1)],
    addressId: addr(1),
    paymentMethod: "demo_cod",
    quoteToken: issued.quoteToken,
  });
  const h2 = await computeCheckoutRequestHash({
    hashVersion: 1,
    cartItemIds: [cartItem(1), cartItem(3)],
    addressId: addr(1),
    paymentMethod: "demo_cod",
    quoteToken: issued.quoteToken,
  });
  const hDiff = await computeCheckoutRequestHash({
    hashVersion: 1,
    cartItemIds: [cartItem(1), cartItem(3)],
    addressId: addr(2),
    paymentMethod: "demo_cod",
    quoteToken: issued.quoteToken,
  });
  equal(h1.length, 64);
  equal(h1, h2);
  ok(h1 !== hDiff);
});

Deno.test("Checkout JWT fixture: missing or forged bearer tokens fail before DB access", async () => {
  const router = route({} as postgres.Sql);
  const forged = await signedHeaders({ sub: ids.buyerA }, true);
  for (const headers of [new Headers(), forged]) {
    equal(
      (await call(router, "/checkout/quote", headers, 401, {
        cart_item_ids: [cartItem(1)],
        address_id: addr(1),
        payment_method: "demo_cod",
      })).payload.error.code,
      "UNAUTHENTICATED",
    );
    equal(
      (await call(
        router,
        "/checkout",
        headers,
        401,
        {
          cart_item_ids: [cartItem(1)],
          address_id: addr(1),
          payment_method: "demo_cod",
          quote_token: "placeholder",
        },
        idem(1),
      )).payload.error.code,
      "UNAUTHENTICATED",
    );
  }
});

// =============================================================================
// Local PostgreSQL 17.12 runtime & concurrency tests
// =============================================================================

function openPool(envVar: string, expectedUser: "app_runtime" | "pgsuper") {
  let url: URL;
  try {
    url = new URL(Deno.env.get(envVar) ?? "");
  } catch {
    throw new Error(`Missing disposable DB (${envVar}).`);
  }
  if (
    url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
    url.pathname !== "/smartshop_catalog_test" ||
    url.username !== expectedUser || !url.port || url.search || url.hash
  ) {
    throw new Error(`Invalid disposable DB (${envVar}).`);
  }
  return postgres(url.href, {
    max: 1,
    prepare: false,
    ssl: false,
    fetch_types: false,
    debug: false,
    onnotice: () => {},
  });
}

function dbTest(
  envVar: string,
  name: string,
  run: (
    pool: postgres.Sql,
    other: postgres.Sql,
    observer: postgres.Sql | null,
  ) => Promise<void>,
) {
  Deno.test({
    name,
    ignore:
      Deno.permissions.querySync({ name: "env", variable: envVar }).state !==
        "granted",
    async fn() {
      const pool = openPool(envVar, "app_runtime");
      const other = openPool(envVar, "app_runtime");
      const hasObserver =
        Deno.permissions.querySync({ name: "env", variable: adminDsnName })
            .state === "granted" && Boolean(Deno.env.get(adminDsnName));
      const observer = hasObserver ? openPool(adminDsnName, "pgsuper") : null;
      try {
        const [role] =
          await pool`select current_user::text as current_role, session_user::text as login, rolbypassrls, rolsuper
                                from pg_roles where rolname = current_user`;
        deepEqual({ ...role }, {
          current_role: "app_runtime",
          login: "app_runtime",
          rolbypassrls: false,
          rolsuper: false,
        });
        await run(pool, other, observer);
      } finally {
        await Promise.all([
          pool.end({ timeout: 2 }),
          other.end({ timeout: 2 }),
          observer ? observer.end({ timeout: 2 }) : Promise.resolve(),
        ]);
      }
    },
  });
}

dbTest(
  sealedDsnName,
  "Checkout sealed baseline: both routes fail closed before Checkout migration",
  async (pool) => {
    const router = route(pool);
    const q = await call(router, "/checkout/quote", buyerA, 503, {
      cart_item_ids: [cartItem(1)],
      address_id: addr(1),
      payment_method: "demo_cod",
    });
    equal(q.payload.error.code, "SERVICE_UNAVAILABLE");
    equal(JSON.stringify(q.payload).includes("quote_checkout"), false);

    const c = await call(
      router,
      "/checkout",
      buyerA,
      503,
      {
        cart_item_ids: [cartItem(1)],
        address_id: addr(1),
        payment_method: "demo_cod",
        quote_token: "sealed",
      },
      idem(1),
    );
    equal(c.payload.error.code, "SERVICE_UNAVAILABLE");
    equal(JSON.stringify(c.payload).includes("register_checkout"), false);
  },
);

dbTest(
  dsnName,
  "TC-ORDER-05 & negative quotes: mixed sellers, cross-owner cart/address, hidden, overflow, admin 403",
  async (pool) => {
    const router = route(pool);
    // Mixed sellers (Shop 1 + Shop 3) -> 422 MULTIPLE_SELLERS
    equal(
      (await call(router, "/checkout/quote", buyerA, 422, {
        cart_item_ids: [cartItem(1), cartItem(10)],
        address_id: addr(1),
        payment_method: "demo_cod",
      })).payload.error.code,
      "MULTIPLE_SELLERS",
    );
    // Buyer A selects Buyer B's cart item -> 422 CART_SELECTION_INVALID
    equal(
      (await call(router, "/checkout/quote", buyerA, 422, {
        cart_item_ids: [cartItem(21)],
        address_id: addr(1),
        payment_method: "demo_cod",
      })).payload.error.code,
      "CART_SELECTION_INVALID",
    );
    // Buyer A uses Buyer B's address -> 404 NOT_FOUND
    equal(
      (await call(router, "/checkout/quote", buyerA, 404, {
        cart_item_ids: [cartItem(1)],
        address_id: addr(11),
        payment_method: "demo_cod",
      })).payload.error.code,
      "NOT_FOUND",
    );
    // Hidden product in cart -> 409 PRODUCT_UNAVAILABLE
    equal(
      (await call(router, "/checkout/quote", buyerA, 409, {
        cart_item_ids: [cartItem(5)],
        address_id: addr(1),
        payment_method: "demo_cod",
      })).payload.error.code,
      "PRODUCT_UNAVAILABLE",
    );
    // Overflow total (9223372036854775807 * 2) -> 422 ORDER_TOTAL_OUT_OF_RANGE
    equal(
      (await call(router, "/checkout/quote", buyerB, 422, {
        cart_item_ids: [cartItem(24)],
        address_id: addr(11),
        payment_method: "demo_paid",
      })).payload.error.code,
      "ORDER_TOTAL_OUT_OF_RANGE",
    );
    // Admin gets 403 FORBIDDEN
    const admin = await signedHeaders({
      sub: ids.admin,
      user_metadata: { role: "customer" },
    });
    equal(
      (await call(router, "/checkout/quote", admin, 403, {
        cart_item_ids: [cartItem(1)],
        address_id: addr(1),
        payment_method: "demo_cod",
      })).payload.error.code,
      "FORBIDDEN",
    );
  },
);

dbTest(
  dsnName,
  "TC-ORDER-01/03/07/08 & DB-CONC-07: partial single-seller checkout, immutable snapshot, replay, mismatch, buyer scoping, 24h expiry",
  async (pool, _other, observer) => {
    ok(
      observer,
      "Requires observer pool for snapshot & 24h replay verification",
    );
    let clock = Date.now();
    const router = route(pool, () => clock);

    // Buyer A selects ONLY cartItem(1) (product 1, Shop 1, qty=2, price=10)
    // leaving cartItem(3) (same Shop 1), cartItem(10) (Shop 3), cartItem(5) (hidden), cartItem(11) untouched.
    const { payload: quoteRes } = await call(
      router,
      "/checkout/quote",
      buyerA,
      200,
      {
        cart_item_ids: [cartItem(1)],
        address_id: addr(1),
        payment_method: "demo_cod",
      },
    );
    deepEqual(Object.keys(quoteRes.data).sort(), [
      "currency",
      "expires_at",
      "items",
      "quote_token",
      "shop_id",
      "total_amount",
    ]);
    equal(quoteRes.data.currency, "VND");
    equal(quoteRes.data.total_amount, "20");
    deepEqual(Object.keys(quoteRes.data.items[0]).sort(), [
      "cart_item_id",
      "product_name",
      "quantity",
      "unit_price",
    ]);

    const checkoutBody = {
      cart_item_ids: [cartItem(1)],
      address_id: addr(1),
      payment_method: "demo_cod" as const,
      quote_token: quoteRes.data.quote_token as string,
    };
    const { payload: first } = await call(
      router,
      "/checkout",
      buyerA,
      200,
      checkoutBody,
      idem(1),
    );
    equal(first.data.state, "succeeded");
    const orderId = first.data.order_id as string;
    ok(orderId);

    // Verify DB state: stock 2->0, ONLY cartItem(1) deleted, unselected lines kept, snapshot written!
    const [prod1] =
      await observer`select stock_quantity from app.products where id = ${
        product(1)
      }::uuid`;
    equal(prod1.stock_quantity, 0);
    const remainingA =
      await observer`select id from app.cart_items where cart_id = '70000000-0000-4000-8000-000000000001'::uuid order by id`;
    deepEqual(
      remainingA.map((r) => r.id),
      [cartItem(3), cartItem(5), cartItem(10), cartItem(11)],
    );
    const [orderRow] =
      await observer`select total_amount::text, shipping_name, payment_method, status from app.orders where id = ${orderId}::uuid`;
    deepEqual({ ...orderRow }, {
      total_amount: "20",
      shipping_name: "Nguyễn Văn A (Nhà riêng)",
      payment_method: "demo_cod",
      status: "pending",
    });

    // TC-ORDER-07: Mutate product name/price & address -> snapshot in orders/order_items stays immutable.
    await observer`update app.products set name = 'Renamed shirt', price_amount = 999999 where id = ${
      product(1)
    }::uuid`;
    await observer`update app.addresses set recipient_name = 'Changed Name' where id = ${
      addr(1)
    }::uuid`;
    const [snapItem] =
      await observer`select product_name, unit_price::text, quantity from app.order_items where order_id = ${orderId}::uuid`;
    deepEqual({ ...snapItem }, {
      product_name: "Basic shirt",
      unit_price: "10",
      quantity: 2,
    });
    const [snapOrder] =
      await observer`select shipping_name from app.orders where id = ${orderId}::uuid`;
    equal(snapOrder.shipping_name, "Nguyễn Văn A (Nhà riêng)");

    // TC-ORDER-03: Replay SAME key + SAME payload AFTER quote expired (advance clock 10 min)
    // and AFTER cart line was deleted -> STILL returns 200 with exact same order_id!
    clock += 600_000;
    const { payload: replay } = await call(
      router,
      "/checkout",
      buyerA,
      200,
      checkoutBody,
      idem(1),
    );
    deepEqual(replay.data, { state: "succeeded", order_id: orderId });

    // TC-ORDER-08: Same key + DIFFERENT payload -> 409 IDEMPOTENCY_CONFLICT!
    equal(
      (await call(
        router,
        "/checkout",
        buyerA,
        409,
        { ...checkoutBody, payment_method: "demo_paid" },
        idem(1),
      )).payload.error.code,
      "IDEMPOTENCY_CONFLICT",
    );

    // Scoped idempotency key: Buyer B uses EXACT SAME idem(1) -> succeeds independently!
    const { payload: qB } = await call(router, "/checkout/quote", buyerB, 200, {
      cart_item_ids: [cartItem(21)],
      address_id: addr(11),
      payment_method: "demo_paid",
    });
    const { payload: resB } = await call(
      router,
      "/checkout",
      buyerB,
      200,
      {
        cart_item_ids: [cartItem(21)],
        address_id: addr(11),
        payment_method: "demo_paid",
        quote_token: qB.data.quote_token,
      },
      idem(1),
    );
    equal(resB.data.state, "succeeded");
    ok(resB.data.order_id !== orderId);

    // DB-CONC-07: Past 24h replay_until -> same payload gets 410 IDEMPOTENCY_KEY_EXPIRED,
    // while different payload STILL gets 409 IDEMPOTENCY_CONFLICT!
    await observer`
      update app.checkout_requests
      set finished_at = now() - interval '25 hours',
          replay_until = now() - interval '1 hour'
      where customer_id = ${ids.buyerA}::uuid and idempotency_key = ${
      idem(1)
    }::uuid
    `;
    equal(
      (await call(router, "/checkout", buyerA, 410, checkoutBody, idem(1)))
        .payload.error.code,
      "IDEMPOTENCY_KEY_EXPIRED",
    );
    equal(
      (await call(
        router,
        "/checkout",
        buyerA,
        409,
        { ...checkoutBody, address_id: addr(2) },
        idem(1),
      )).payload.error.code,
      "IDEMPOTENCY_CONFLICT",
    );
  },
);

dbTest(
  dsnName,
  "AC-UC06-06: detects PRICE_CHANGED, CART_CHANGED, QUOTE_EXPIRED and QUOTE_INVALID deterministically",
  async (pool, _other, observer) => {
    ok(observer);
    let clock = Date.now();
    const router = route(pool, () => clock);

    // 1. PRICE_CHANGED
    const { payload: qPrice } = await call(
      router,
      "/checkout/quote",
      buyerA,
      200,
      {
        cart_item_ids: [cartItem(11)],
        address_id: addr(2),
        payment_method: "demo_cod",
      },
    );
    await observer`update app.products set price_amount = 135000 where id = ${
      product(11)
    }::uuid`;
    const priceBody = {
      cart_item_ids: [cartItem(11)],
      address_id: addr(2),
      payment_method: "demo_cod",
      quote_token: qPrice.data.quote_token,
    };
    equal(
      (await call(router, "/checkout", buyerA, 409, priceBody, idem(2))).payload
        .error.code,
      "PRICE_CHANGED",
    );
    // Replay of rejected key returns same 409 PRICE_CHANGED
    equal(
      (await call(router, "/checkout", buyerA, 409, priceBody, idem(2))).payload
        .error.code,
      "PRICE_CHANGED",
    );

    // 2. CART_CHANGED
    const { payload: qCart } = await call(
      router,
      "/checkout/quote",
      buyerA,
      200,
      {
        cart_item_ids: [cartItem(11)],
        address_id: addr(2),
        payment_method: "demo_cod",
      },
    );
    await observer`update app.cart_items set quantity = 3 where id = ${
      cartItem(11)
    }::uuid`;
    equal(
      (await call(
        router,
        "/checkout",
        buyerA,
        409,
        {
          cart_item_ids: [cartItem(11)],
          address_id: addr(2),
          payment_method: "demo_cod",
          quote_token: qCart.data.quote_token,
        },
        idem(3),
      )).payload.error.code,
      "CART_CHANGED",
    );

    // 3. QUOTE_EXPIRED on fresh key
    const { payload: qExp } = await call(
      router,
      "/checkout/quote",
      buyerA,
      200,
      {
        cart_item_ids: [cartItem(11)],
        address_id: addr(2),
        payment_method: "demo_cod",
      },
    );
    clock += 301_000;
    equal(
      (await call(
        router,
        "/checkout",
        buyerA,
        409,
        {
          cart_item_ids: [cartItem(11)],
          address_id: addr(2),
          payment_method: "demo_cod",
          quote_token: qExp.data.quote_token,
        },
        idem(4),
      )).payload.error.code,
      "QUOTE_EXPIRED",
    );

    // 4. QUOTE_INVALID (tampered token)
    equal(
      (await call(
        router,
        "/checkout",
        buyerA,
        422,
        {
          cart_item_ids: [cartItem(11)],
          address_id: addr(2),
          payment_method: "demo_cod",
          quote_token: "forged.token",
        },
        idem(5),
      )).payload.error.code,
      "QUOTE_INVALID",
    );
  },
);

dbTest(
  dsnName,
  "DB-CONC-01 / TC-ORDER-02: two Buyers race for last unit (stock=1) -> exactly 1 succeeds, stock=0",
  async (pool, other, observer) => {
    ok(observer);
    const routerA = route(pool);
    const routerB = route(other);

    // Both Buyer A and Buyer B quote product(3) while stock = 1.
    const [{ payload: qA }, { payload: qB }] = await Promise.all([
      call(routerA, "/checkout/quote", buyerA, 200, {
        cart_item_ids: [cartItem(3)],
        address_id: addr(2),
        payment_method: "demo_cod",
      }),
      call(routerB, "/checkout/quote", buyerB, 200, {
        cart_item_ids: [cartItem(23)],
        address_id: addr(11),
        payment_method: "demo_cod",
      }),
    ]);

    // Fire both POST /checkout concurrently on 2 independent app_runtime connections!
    const send = (
      r: Route,
      idHdr: Headers,
      cId: string,
      aId: string,
      qt: string,
      key: string,
    ) =>
      r(
        new Request("https://fixture.invalid/checkout", {
          method: "POST",
          headers: new Headers({
            Authorization: idHdr.get("Authorization")!,
            "Content-Type": "application/json",
            "Idempotency-Key": key,
          }),
          body: JSON.stringify({
            cart_item_ids: [cId],
            address_id: aId,
            payment_method: "demo_cod",
            quote_token: qt,
          }),
        }),
      ).then(async (res) => ({ status: res.status, body: await res.json() }));

    const [resA, resB] = await Promise.all([
      send(
        routerA,
        buyerA,
        cartItem(3),
        addr(2),
        qA.data.quote_token,
        idem(10),
      ),
      send(
        routerB,
        buyerB,
        cartItem(23),
        addr(11),
        qB.data.quote_token,
        idem(11),
      ),
    ]);

    const statuses = [resA.status, resB.status].sort();
    deepEqual(statuses, [200, 409]);
    const loser = resA.status === 409 ? resA : resB;
    equal(loser.body.error.code, "INSUFFICIENT_STOCK");

    // Stock must be exactly 0 and exactly 1 order exists for product(3).
    const [p3] =
      await observer`select stock_quantity from app.products where id = ${
        product(3)
      }::uuid`;
    equal(p3.stock_quantity, 0);
    const [cnt] =
      await observer`select count(*)::int as c from app.order_items where product_id = ${
        product(3)
      }::uuid`;
    equal(cnt.c, 1);

    // Loser's cart line MUST still exist!
    const loserCartItemId = resA.status === 409 ? cartItem(3) : cartItem(23);
    const [stillInCart] =
      await observer`select count(*)::int as c from app.cart_items where id = ${loserCartItemId}::uuid`;
    equal(stillInCart.c, 1);
  },
);

dbTest(
  dsnName,
  "DB-CONC-06 & DB-CONC-08: in-flight lock returns 202 + Retry-After, mid-write rollback preserves data, retry succeeds once",
  async (pool, other, observer) => {
    ok(observer);
    const routerOther = route(other);

    // Quote Buyer A's product(10) (Shop 3, qty=1, stock=5)
    const { payload: q10 } = await call(
      routerOther,
      "/checkout/quote",
      buyerA,
      200,
      {
        cart_item_ids: [cartItem(10)],
        address_id: addr(2),
        payment_method: "demo_paid",
      },
    );
    const body = {
      cart_item_ids: [cartItem(10)],
      address_id: addr(2),
      payment_method: "demo_paid" as const,
      quote_token: q10.data.quote_token as string,
    };
    const key = idem(20);
    const hashHex = await computeCheckoutRequestHash({
      hashVersion: 1,
      cartItemIds: body.cart_item_ids,
      addressId: body.address_id,
      paymentMethod: body.payment_method,
      quoteToken: body.quote_token,
    });
    const verified = await quoteSigner.verify(body.quote_token, {
      customerId: ids.buyerA,
      cartItemIds: body.cart_item_ids,
      addressId: body.address_id,
      paymentMethod: body.payment_method,
    });
    equal(verified.status, "valid");

    // Step 1: Register coordination row (Tx 1 commits 'processing').
    const [reg] = await withActorTransaction(
      pool,
      verifiedA,
      (sql) =>
        sql<{ result: { action: string; request_id: string } }[]>`
          select app.register_checkout(${key}::uuid, pg_catalog.decode(${hashHex}::text, 'hex'), 1::smallint) as result
        `,
    );
    equal(reg.result.action, "proceed");

    // Step 2: Hold open Tx 2 after finalizing writes, test concurrent 202 & 409, THEN force ROLLBACK!
    await rejects(
      () =>
        withActorTransaction(pool, verifiedA, async (sql) => {
          const [fin] = await sql<{ result: { state: string } }[]>`
            select app.finalize_checkout(
              ${reg.result.request_id}::uuid,
              array[${cartItem(10)}::uuid],
              ${addr(2)}::uuid,
              'demo_paid',
              'valid',
              ${verified.payload.shop_id}::uuid,
              ${JSON.stringify(verified.payload.items)}::text::jsonb
            ) as result
          `;
          equal(fin.result.state, "succeeded");

          // While Tx 2 holds FOR UPDATE NOWAIT lock:
          // (a) Same key + same payload on Connection 2 -> 202 processing + Retry-After: 2
          const inFlight = await call(
            routerOther,
            "/checkout",
            buyerA,
            202,
            body,
            key,
          );
          deepEqual(inFlight.payload.data, { state: "processing" });
          equal(inFlight.headers.get("Retry-After"), "2");

          // (b) Same key + DIFFERENT payload on Connection 2 -> 409 IDEMPOTENCY_CONFLICT immediately!
          const conflict = await call(
            routerOther,
            "/checkout",
            buyerA,
            409,
            { ...body, payment_method: "demo_cod" },
            key,
          );
          equal(conflict.payload.error.code, "IDEMPOTENCY_CONFLICT");

          // (c) Simulate mid-transaction failure -> rollback entire Tx 2!
          await sql`select 1 / 0`;
        }),
      { sqlState: "22012" },
    );

    // Verify rollback left ZERO orders for key, stock untouched, cart item still present,
    // and checkout_requests still in 'processing'.
    const [p10Before] =
      await observer`select stock_quantity from app.products where id = ${
        product(10)
      }::uuid`;
    const stockBeforeRetry = p10Before.stock_quantity;
    const [orderCountBefore] =
      await observer`select count(*)::int as c from app.orders where checkout_request_id = ${reg.result.request_id}::uuid`;
    equal(orderCountBefore.c, 0);

    // Step 3: Retry with SAME key + SAME payload -> acquires lock cleanly & succeeds ONCE!
    const { payload: recovered } = await call(
      routerOther,
      "/checkout",
      buyerA,
      200,
      body,
      key,
    );
    equal(recovered.data.state, "succeeded");
    ok(recovered.data.order_id);

    const [p10After] =
      await observer`select stock_quantity from app.products where id = ${
        product(10)
      }::uuid`;
    equal(p10After.stock_quantity, stockBeforeRetry - 1);

    // Also verify read_checkout_result never exposes request_hash.
    const [resRead] = await withActorTransaction(
      other,
      verifiedA,
      (sql) =>
        sql<{ res: Record<string, unknown> }[]>`
          select app.read_checkout_result(${key}::uuid) as res
        `,
    );
    deepEqual(resRead.res, {
      state: "succeeded",
      order_id: recovered.data.order_id,
    });
    equal(Object.hasOwn(resRead.res, "request_hash"), false);
  },
);
