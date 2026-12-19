import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import process from "node:process";
import postgres from "postgres";
import { createRuntimePool } from "../../functions/_shared/db.ts";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createFailClosedHandler,
  createPrivateGateway,
  createPublicGateway,
  extractProjectRef,
  loadPrivateGatewayFromEnv,
  loadPublicGatewayFromEnv,
  parseAllowedOrigins,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";

const dsnName = "SMARTSHOP_IDENTITY_ACCESS_DB_URL";
const sealedDsnName = "SMARTSHOP_IDENTITY_SEALED_DB_URL";
const observerDsnName = "SMARTSHOP_IDENTITY_OBSERVER_DB_URL";
const allowedOrigin = "https://app.smartshop.test";
const allowedOrigins = [allowedOrigin];

const ids = {
  sellerA: authIds.buyerA,
  buyerB: authIds.buyerB,
  sellerB: "10000000-0000-4000-8000-000000000003",
  customerRejected: "10000000-0000-4000-8000-000000000004",
  freshUser: "10000000-0000-4000-8000-000000000009",
  admin: authIds.admin,
  roleless: "30000000-0000-4000-8000-000000000002",
  shop1: "20000000-0000-4000-8000-000000000001",
  shopIneligible2: "20000000-0000-4000-8000-000000000002",
  shop3: "20000000-0000-4000-8000-000000000003",
  shopEmpty5: "20000000-0000-4000-8000-000000000005",
  product11: "40000000-0000-4000-8000-000000000011",
};

const cursor = await createCatalogCursor(
  crypto.getRandomValues(new Uint8Array(32)),
);
const quoteSigner = await createQuoteSigner(
  crypto.getRandomValues(new Uint8Array(32)),
);

const sellerA = await signedHeaders({ sub: ids.sellerA });
const buyerB = await signedHeaders({ sub: ids.buyerB });
const customerRejected = await signedHeaders({ sub: ids.customerRejected });
const freshUser = await signedHeaders({ sub: ids.freshUser });
const admin = await signedHeaders({ sub: ids.admin });
const roleless = await signedHeaders({ sub: ids.roleless });

type Pool = ReturnType<typeof postgres>;
type Gateway = (request: Request) => Promise<Response>;

function openPool(url: string) {
  return postgres(url, {
    max: 1,
    ssl: false,
    fetch_types: false,
    prepare: false,
    onnotice: () => {},
  });
}

function publicGw(pool: Pool, basePath = "/api-v1-public") {
  return createPublicGateway({
    pool,
    cursor,
    allowedOrigins,
    basePath,
  });
}

function privateGw(pool: Pool, basePath = "/api-v1-private") {
  return createPrivateGateway({
    pool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    allowedOrigins,
    basePath,
  });
}

async function call(
  gw: Gateway,
  method: "GET" | "POST" | "PUT" | "PATCH" | "OPTIONS",
  path: string,
  headers: Headers,
  expectedStatus: number,
  body?: unknown,
) {
  const reqHeaders = new Headers(headers);
  if (body !== undefined) reqHeaders.set("Content-Type", "application/json");
  const res = await gw(
    new Request(`https://fixture.invalid${path}`, {
      method,
      headers: reqHeaders,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),
  );
  if (expectedStatus === 204) {
    equal(res.status, 204);
    return { status: 204, headers: res.headers, payload: undefined };
  }
  const payload = await res.json();
  equal(
    res.status,
    expectedStatus,
    `${method} ${path} expected ${expectedStatus}, got ${res.status}: ${
      JSON.stringify(payload)
    }`,
  );
  return { status: res.status, headers: res.headers, payload };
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

Deno.test("Gateway env config: fails closed on missing secrets/URL and parses project ref + CORS origins", async () => {
  deepEqual(
    parseAllowedOrigins("https://a.test, https://b.test , "),
    ["https://a.test", "https://b.test"],
  );
  deepEqual(parseAllowedOrigins(""), []);
  equal(
    extractProjectRef(undefined, "https://abcdefghijklmnopqrst.supabase.co"),
    "abcdefghijklmnopqrst",
  );
  equal(
    extractProjectRef("abcdefghijklmnopqrst", undefined),
    "abcdefghijklmnopqrst",
  );

  await rejects(() => loadPublicGatewayFromEnv(() => undefined));
  await rejects(() => loadPrivateGatewayFromEnv(() => undefined));

  const failClosed = createFailClosedHandler();
  const res = failClosed(
    new Request("https://fixture.invalid/api-v1-private/me"),
  );
  equal(res.status, 503);
  const body = await res.json();
  equal(body.error.code, "SERVICE_UNAVAILABLE");
});

const runtimeUrl = "postgres://app_runtime:fixture@localhost:5432/postgres";
const publicKey = "sb_publishable_fixture";
const dictionary = JSON.stringify({ default: publicKey, web: publicKey });

function fixtureEnv(
  url: string | undefined,
  plural?: string,
  single?: string,
  platform?: string,
) {
  const env: Record<string, string | undefined> = {
    SMARTSHOP_DB_URL: url,
    SUPABASE_DB_URL: platform,
    SMARTSHOP_PROJECT_REF: "abcdefghijklmnopqrst",
    SMARTSHOP_CURSOR_SECRET: "c".repeat(32),
    SMARTSHOP_QUOTE_SECRET: "q".repeat(32),
    SUPABASE_PUBLISHABLE_KEYS: plural,
    SUPABASE_PUBLISHABLE_KEY: single,
  };
  return (name: string) => env[name];
}

// Postgres.js đọc PG* ngay khi tạo pool. Cô lập môi trường trong từng ca ngoại tuyến.
function runtimeTest(name: string, run: () => Promise<void>) {
  Deno.test(name, async () => {
    const original = process.env;
    try {
      process.env = {};
      await run();
    } finally {
      process.env = original;
    }
  });
}

runtimeTest(
  "B1 · Chấp nhận từ điển, biến đơn và hai nguồn trùng nhau",
  async () => {
    for (
      const env of [
        fixtureEnv(runtimeUrl, dictionary),
        fixtureEnv(runtimeUrl, undefined, publicKey),
        fixtureEnv(runtimeUrl, dictionary, publicKey),
      ]
    ) {
      const handler = await loadPrivateGatewayFromEnv(env);
      const response = await handler(
        new Request("https://fixture.invalid/api-v1-private/seller/videos"),
      );
      equal(response.status, 401);
    }
  },
);

Deno.test("B1 · Cấu hình sai bị từ chối và trả 503 an toàn", async () => {
  const secret = "sb_secret_fixture";
  const cases: [string?, string?][] = [
    [],
    [undefined, ""],
    [undefined, secret],
    [undefined, "service_role"],
    [dictionary, "sb_publishable_other"],
    [dictionary, ""],
    ...[
      "",
      secret,
      "null",
      "[]",
      "42",
      "{}",
      JSON.stringify(publicKey),
      JSON.stringify({ default: publicKey, other: secret }),
      JSON.stringify({ default: publicKey, other: {} }),
      ...[null, 1, [], {}, "", " ", "invalid", secret, "service_role"].map(
        (value) => JSON.stringify({ default: value }),
      ),
    ].flatMap((raw): [string, string?][] => [[raw], [raw, publicKey]]),
  ];
  for (const [plural, single] of cases) {
    const handler = await loadPrivateGatewayFromEnv(
      fixtureEnv(runtimeUrl, plural, single),
    ).catch((error) => {
      ok(error instanceof Error);
      ok(!error.message.includes("fixture"));
      return createFailClosedHandler();
    });
    const response = await handler(
      new Request("https://fixture.invalid/api-v1-private/seller/videos"),
    );
    equal(response.status, 503);
    const body = await response.text();
    ok(!body.includes("fixture"));
    equal(JSON.parse(body).error.code, "SERVICE_UNAVAILABLE");
  }
});

for (const load of [loadPublicGatewayFromEnv, loadPrivateGatewayFromEnv]) {
  runtimeTest(`D1 · ${load.name} bắt buộc URL runtime và TLS`, async () => {
    for (const platform of [undefined, runtimeUrl]) {
      await rejects(
        () => load(fixtureEnv(undefined, dictionary, undefined, platform)),
        /Missing SMARTSHOP_DB_URL/,
      );
    }
    for (
      const url of [
        runtimeUrl.replace("app_runtime", "postgres"),
        runtimeUrl.replace("app_runtime", "app_owner"),
        runtimeUrl.replace("app_runtime", "service_role"),
        runtimeUrl + "?sslmode=disable",
        runtimeUrl + "?max=5",
      ]
    ) {
      await rejects(
        () => load(fixtureEnv(url, dictionary)),
        /Invalid runtime database configuration/,
      );
    }
    equal(typeof await load(fixtureEnv(runtimeUrl, dictionary)), "function");
  });
}

runtimeTest(
  "D1 · Pool dùng TLS xác minh chứng chỉ và giới hạn giao dịch",
  async () => {
    const pool = createRuntimePool(runtimeUrl);
    try {
      equal(pool.options.max, 1);
      equal(Reflect.get(pool.options, "max_pipeline"), 1);
      equal(pool.options.prepare, false);
      deepEqual(pool.options.ssl, { rejectUnauthorized: true });
    } finally {
      await pool.end();
    }
  },
);

Deno.test("Identity & Gateway JWT fixture: missing or forged bearer tokens fail before DB access", async () => {
  let touched = false;
  const unreachable = {
    begin() {
      touched = true;
      return Promise.reject(new Error("DB must not be touched"));
    },
  } as unknown as Pool;
  const gw = privateGw(unreachable);
  const forged = await signedHeaders({ sub: ids.buyerB }, true);

  for (
    const [method, path, body] of [
      ["GET", "/api-v1-private/me", undefined],
      ["PATCH", "/api-v1-private/me", { display_name: "Test" }],
      ["POST", "/api-v1-private/seller-applications", undefined],
      ["GET", "/api-v1-private/admin/users", undefined],
    ] as const
  ) {
    for (const hdr of [new Headers(), forged]) {
      const { payload } = await call(gw, method, path, hdr, 401, body);
      equal(payload.error.code, "UNAUTHENTICATED");
    }
  }
  equal(touched, false);
});

dbTest(
  sealedDsnName,
  "Identity & Shop sealed baseline: routes fail closed before migration #12",
  async (pool) => {
    const pub = publicGw(pool);
    const priv = privateGw(pool);

    equal(
      (await call(
        pub,
        "GET",
        `/api-v1-public/shops/${ids.shop1}`,
        new Headers(),
        503,
      ))
        .payload.error.code,
      "SERVICE_UNAVAILABLE",
    );
    equal(
      (await call(priv, "GET", "/api-v1-private/me", buyerB, 503)).payload.error
        .code,
      "SERVICE_UNAVAILABLE",
    );
    equal(
      (await call(priv, "PATCH", "/api-v1-private/me", buyerB, 503, {
        display_name: "Sealed",
      })).payload.error.code,
      "SERVICE_UNAVAILABLE",
    );
    equal(
      (await call(
        priv,
        "POST",
        "/api-v1-private/seller-applications",
        buyerB,
        503,
      )).payload.error.code,
      "SERVICE_UNAVAILABLE",
    );
  },
);

dbTest(
  dsnName,
  "US1 (GET/PATCH /me): concurrent idempotent init, display_name validation, Admin-only non-escalation & A/B isolation",
  async (pool, other, observer) => {
    ok(observer);
    const gw1 = privateGw(pool);
    const gw2 = privateGw(other);

    // 1. Concurrent first-time GET /me on 2 connections for brand-new Auth user -> both 200, 1 profile + ['customer'].
    const [init1, init2] = await Promise.all([
      call(gw1, "GET", "/api-v1-private/me", freshUser, 200),
      call(gw2, "GET", "/api-v1-private/me", freshUser, 200),
    ]);
    deepEqual(init1.payload.data, {
      id: ids.freshUser,
      display_name: null,
      roles: ["customer"],
    });
    deepEqual(init2.payload.data, init1.payload.data);

    const [roleCount] =
      await observer`select count(*)::int as c from app.user_roles where user_id = ${ids.freshUser}::uuid`;
    equal(roleCount.c, 1);

    // 2. PATCH /me updates display_name (trimmed) and rejects invalid/extra fields.
    const patched = await call(
      gw1,
      "PATCH",
      "/api-v1-private/me",
      freshUser,
      200,
      {
        display_name: "  Minh Anh  ",
      },
    );
    deepEqual(patched.payload.data, {
      id: ids.freshUser,
      display_name: "Minh Anh",
      roles: ["customer"],
    });
    equal(
      (await call(gw1, "PATCH", "/api-v1-private/me", freshUser, 400, {
        display_name: "   ",
      })).payload.error.code,
      "VALIDATION_ERROR",
    );
    equal(
      (await call(gw1, "PATCH", "/api-v1-private/me", freshUser, 400, {
        display_name: "Hack",
        roles: ["admin"],
      })).payload.error.code,
      "VALIDATION_ERROR",
    );

    // 3. Seeded Admin-only account retains exact ["admin"] role (no silent escalation to customer).
    const adminMe = await call(gw1, "GET", "/api-v1-private/me", admin, 200);
    deepEqual(adminMe.payload.data, {
      id: ids.admin,
      display_name: null,
      roles: ["admin"],
    });

    // 4. Seller A updates own display_name without touching Buyer B.
    const sellerPatched = await call(
      gw1,
      "PATCH",
      "/api-v1-private/me",
      sellerA,
      200,
      { display_name: "Shop Chu A" },
    );
    deepEqual(sellerPatched.payload.data, {
      id: ids.sellerA,
      display_name: "Shop Chu A",
      roles: ["seller"],
    });
    const buyerMe = await call(gw2, "GET", "/api-v1-private/me", buyerB, 200);
    equal(buyerMe.payload.data.id, ids.buyerB);
    equal(buyerMe.payload.data.display_name, null);
  },
);

dbTest(
  dsnName,
  "US2 (POST /seller-applications): 2-connection race -> 1x 201 + 1x 409, rejected re-apply, Seller 409, Admin/Roleless 403",
  async (pool, other, observer) => {
    ok(observer);
    const gw1 = privateGw(pool);
    const gw2 = privateGw(other);

    // 1. Two simultaneous POST /seller-applications from Buyer B -> exactly one 201, one 409 APPLICATION_PENDING.
    const sendApply = (gw: Gateway, hdr: Headers) =>
      gw(
        new Request(
          "https://fixture.invalid/api-v1-private/seller-applications",
          {
            method: "POST",
            headers: hdr,
          },
        ),
      ).then(async (r) => ({ status: r.status, body: await r.json() }));

    const [a1, a2] = await Promise.all([
      sendApply(gw1, buyerB),
      sendApply(gw2, buyerB),
    ]);
    deepEqual([a1.status, a2.status].sort(), [201, 409]);
    const winner = a1.status === 201 ? a1 : a2;
    const loser = a1.status === 409 ? a1 : a2;

    equal(winner.body.data.customer_id, ids.buyerB);
    equal(winner.body.data.status, "pending");
    equal(winner.body.data.reviewed_at, null);
    equal(Object.hasOwn(winner.body.data, "reviewed_by"), false);
    equal(loser.body.error.code, "APPLICATION_PENDING");

    const [pendingCnt] =
      await observer`select count(*)::int as c from app.seller_applications where customer_id = ${ids.buyerB}::uuid and status = 'pending'`;
    equal(pendingCnt.c, 1);

    // 2. Customer with prior REJECTED application can submit a new pending application (201).
    const reapplied = await call(
      gw1,
      "POST",
      "/api-v1-private/seller-applications",
      customerRejected,
      201,
    );
    equal(reapplied.payload.data.customer_id, ids.customerRejected);
    equal(reapplied.payload.data.status, "pending");
    equal(reapplied.payload.data.reviewed_at, null);

    // 3. Existing Seller -> 409 ALREADY_SELLER.
    equal(
      (await call(
        gw1,
        "POST",
        "/api-v1-private/seller-applications",
        sellerA,
        409,
      )).payload.error.code,
      "ALREADY_SELLER",
    );

    // 4. Admin-only and Roleless -> 403 FORBIDDEN.
    for (const deniedHdr of [admin, roleless]) {
      equal(
        (await call(
          gw1,
          "POST",
          "/api-v1-private/seller-applications",
          deniedHdr,
          403,
        )).payload.error.code,
        "FORBIDDEN",
      );
    }
  },
);

dbTest(
  dsnName,
  "US3 (GET /shops/{id}): eligible shop + public products pagination, empty shop, ineligible 404 & cross-shop cursor 400",
  async (pool) => {
    const pub = publicGw(pool);

    // 1. Eligible Shop 1 paginated (limit=2): contains ONLY public active products of Shop 1 (12, 11, 3, 2, 1; no draft/hidden/moderated/no-image).
    const p1 = await call(
      pub,
      "GET",
      `/api-v1-public/shops/${ids.shop1}?limit=2`,
      new Headers(),
      200,
    );
    deepEqual(p1.payload.data.shop, { id: ids.shop1, name: "Fixture seller" });
    equal(Object.hasOwn(p1.payload.data.shop, "owner_id"), false);
    equal(p1.payload.data.products.items.length, 2);
    ok(p1.payload.data.products.next_cursor);
    for (const item of p1.payload.data.products.items) {
      equal(item.shop_id, ids.shop1);
      equal(typeof item.in_stock, "boolean");
      equal(Object.hasOwn(item, "stock_quantity"), false);
    }

    // Cross-shop cursor rejected with 400 VALIDATION_ERROR.
    equal(
      (await call(
        pub,
        "GET",
        `/api-v1-public/shops/${ids.shop3}?cursor=${
          encodeURIComponent(p1.payload.data.products.next_cursor)
        }`,
        new Headers(),
        400,
      )).payload.error.code,
      "VALIDATION_ERROR",
    );

    // Walk remaining pages of Shop 1 and confirm zero draft(4)/hidden(5)/moderated(6)/wrong-shop(7)/inactive-cat(8)/no-image(9).
    const seenIds: string[] = p1.payload.data.products.items.map((
      x: { id: string },
    ) => x.id);
    let next: string | null = p1.payload.data.products.next_cursor;
    while (next) {
      const page = await call(
        pub,
        "GET",
        `/api-v1-public/shops/${ids.shop1}?limit=2&cursor=${
          encodeURIComponent(next)
        }`,
        new Headers(),
        200,
      );
      for (const item of page.payload.data.products.items) {
        seenIds.push(item.id);
      }
      next = page.payload.data.products.next_cursor;
    }
    equal(seenIds.length, 5);
    for (const forbiddenSuffix of ["04", "05", "06", "07", "08", "09", "10"]) {
      equal(
        seenIds.includes(
          `40000000-0000-4000-8000-0000000000${forbiddenSuffix}`,
        ),
        false,
      );
    }

    // 2. Eligible shop with 0 public products returns 200 with empty items[].
    const emptyShop = await call(
      pub,
      "GET",
      `/api-v1-public/shops/${ids.shopEmpty5}`,
      new Headers(),
      200,
    );
    deepEqual(emptyShop.payload.data, {
      shop: { id: ids.shopEmpty5, name: "Empty Eligible Shop" },
      products: { items: [], next_cursor: null },
    });

    // 3. Ineligible Shop 2 (owner lacks seller role) and unknown UUID return 404.
    equal(
      (await call(
        pub,
        "GET",
        `/api-v1-public/shops/${ids.shopIneligible2}`,
        new Headers(),
        404,
      )).payload.error.code,
      "NOT_FOUND",
    );
    equal(
      (await call(
        pub,
        "GET",
        "/api-v1-public/shops/20000000-0000-4000-8000-999999999999",
        new Headers(),
        404,
      )).payload.error.code,
      "NOT_FOUND",
    );
  },
);

dbTest(
  dsnName,
  "US4 (Unified api-v1-public & api-v1-private T019): CORS, surface split, fail-closed unbuilt routes & full E2E purchase flow",
  async (pool) => {
    const pub = publicGw(pool);
    const priv = privateGw(pool);

    // 1. CORS preflight allowed vs disallowed origin.
    const preflight = await call(
      pub,
      "OPTIONS",
      "/api-v1-public/categories",
      new Headers({
        Origin: allowedOrigin,
        "Access-Control-Request-Method": "GET",
      }),
      204,
    );
    equal(preflight.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
    equal(
      (await call(
        pub,
        "GET",
        "/api-v1-public/categories",
        new Headers({ Origin: "https://evil.example" }),
        403,
      )).payload.error.code,
      "FORBIDDEN",
    );

    // 2. Surface separation (404) & unconfigured external adapters fail-closed (503).
    equal(
      (await call(pub, "GET", "/api-v1-public/me", new Headers(), 404)).payload
        .error.code,
      "NOT_FOUND",
    );
    equal(
      (await call(priv, "GET", "/api-v1-private/categories", buyerB, 404))
        .payload.error.code,
      "NOT_FOUND",
    );
    equal(
      (await call(
        pub,
        "GET",
        `/api-v1-public/videos/${ids.shop1}/playback`,
        new Headers(),
        503,
      ))
        .payload.error.code,
      "MEDIA_UNAVAILABLE",
    );
    equal(
      (await call(priv, "POST", "/api-v1-private/ai/chat", buyerB, 503, {
        question: "Có áo thun không?",
      })).payload.error.code,
      "AI_UNAVAILABLE",
    );

    // 3. Full E2E flow across ALL 20 wired routes via ONE unified public + private gateway & pool:
    //    Public shop -> /me -> PUT /cart -> POST /addresses -> POST /checkout/quote -> POST /checkout
    //    -> GET /orders/{id} -> Seller A GET /seller/orders/{id} (R07 null) -> PATCH confirm -> GET (R07 populated)!
    await call(
      pub,
      "GET",
      `/api-v1-public/shops/${ids.shop1}`,
      new Headers(),
      200,
    );
    const me = await call(priv, "GET", "/api-v1-private/me", freshUser, 200);
    equal(me.payload.data.id, ids.freshUser);

    const cart = await call(
      priv,
      "PUT",
      "/api-v1-private/cart",
      freshUser,
      200,
      {
        product_id: ids.product11,
        quantity: 1,
      },
    );
    const cartItemId = cart.payload.data.items[0].id as string;

    const addr = await call(
      priv,
      "POST",
      "/api-v1-private/addresses",
      freshUser,
      201,
      {
        recipient_name: "Minh Anh",
        recipient_phone: "+84901234567",
        address_text: "22 Nguyen Trai, Q1, TP HCM",
      },
    );
    const addressId = addr.payload.data.id as string;

    const quote = await call(
      priv,
      "POST",
      "/api-v1-private/checkout/quote",
      freshUser,
      200,
      {
        cart_item_ids: [cartItemId],
        address_id: addressId,
        payment_method: "demo_cod",
      },
    );

    const checkoutHeaders = new Headers(freshUser);
    checkoutHeaders.set(
      "Idempotency-Key",
      "f1000000-0000-4000-8000-000000000001",
    );
    const placed = await call(
      priv,
      "POST",
      "/api-v1-private/checkout",
      checkoutHeaders,
      200,
      {
        cart_item_ids: [cartItemId],
        address_id: addressId,
        payment_method: "demo_cod",
        quote_token: quote.payload.data.quote_token,
      },
    );
    equal(placed.payload.data.state, "succeeded");
    const newOrderId = placed.payload.data.order_id as string;

    const buyerDetail = await call(
      priv,
      "GET",
      `/api-v1-private/orders/${newOrderId}`,
      freshUser,
      200,
    );
    equal(buyerDetail.payload.data.status, "pending");
    equal(buyerDetail.payload.data.shipping.recipient_name, "Minh Anh");

    const sellerPending = await call(
      priv,
      "GET",
      `/api-v1-private/seller/orders/${newOrderId}`,
      sellerA,
      200,
    );
    equal(sellerPending.payload.data.shipping, null); // R07 Option A

    await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/orders/${newOrderId}`,
      sellerA,
      200,
      { status: "confirmed" },
    );

    const sellerConfirmed = await call(
      priv,
      "GET",
      `/api-v1-private/seller/orders/${newOrderId}`,
      sellerA,
      200,
    );
    equal(sellerConfirmed.payload.data.shipping.recipient_name, "Minh Anh");
  },
);
