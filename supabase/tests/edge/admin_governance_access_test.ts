import { deepEqual, equal, ok } from "node:assert/strict";
import postgres from "postgres";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  createPublicGateway,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";

const dsnName = "SMARTSHOP_ADMIN_ACCESS_DB_URL";
const sealedDsnName = "SMARTSHOP_ADMIN_SEALED_DB_URL";
const observerDsnName = "SMARTSHOP_ADMIN_OBSERVER_DB_URL";
const allowedOrigins = ["https://app.smartshop.test"];

const ids = {
  sellerA: authIds.buyerA,
  buyerB: authIds.buyerB,
  customerD: "10000000-0000-4000-8000-000000000006",
  customerE: "10000000-0000-4000-8000-000000000007",
  customerF: "10000000-0000-4000-8000-000000000008",
  admin: authIds.admin,
  roleless: "30000000-0000-4000-8000-000000000002",
  shop1: "20000000-0000-4000-8000-000000000001",
  product1: "40000000-0000-4000-8000-000000000001",
  video1: "60000000-0000-4000-8000-000000000001",
  app2: "f0000000-0000-4000-8000-000000000002",
  app3: "f0000000-0000-4000-8000-000000000003",
  app4: "f0000000-0000-4000-8000-000000000004",
};

const cursor = await createCatalogCursor(
  crypto.getRandomValues(new Uint8Array(32)),
);
const quoteSigner = await createQuoteSigner(
  crypto.getRandomValues(new Uint8Array(32)),
);

const sellerA = await signedHeaders({ sub: ids.sellerA });
const buyerB = await signedHeaders({
  sub: ids.buyerB,
  app_metadata: { role: "admin" },
}); // forged JWT metadata ignored!
const customerD = await signedHeaders({ sub: ids.customerD });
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

function publicGw(pool: Pool) {
  return createPublicGateway({
    pool,
    cursor,
    allowedOrigins,
    basePath: "/api-v1-public",
  });
}

function privateGw(pool: Pool) {
  return createPrivateGateway({
    pool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    allowedOrigins,
    basePath: "/api-v1-private",
  });
}

async function call(
  gw: Gateway,
  method: "GET" | "PATCH",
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

Deno.test("Admin Governance JWT fixture: missing or forged bearer tokens fail before DB access", async () => {
  let touched = false;
  const unreachable = {
    begin() {
      touched = true;
      return Promise.reject(new Error("DB must not be touched"));
    },
  } as unknown as Pool;
  const gw = privateGw(unreachable);
  const forged = await signedHeaders({ sub: ids.admin }, true);

  for (
    const [method, path, body] of [
      ["GET", "/api-v1-private/admin/seller-applications", undefined],
      [
        "PATCH",
        `/api-v1-private/admin/seller-applications/${ids.app2}`,
        { decision: "approved" },
      ],
      ["GET", "/api-v1-private/admin/users", undefined],
      [
        "PATCH",
        `/api-v1-private/admin/content/${ids.product1}/visibility`,
        { resource_type: "product", visible: false },
      ],
      ["GET", "/api-v1-private/admin/orders", undefined],
    ] as const
  ) {
    for (const hdr of [new Headers(), forged]) {
      equal(
        (await call(gw, method, path, hdr, 401, body)).payload.error.code,
        "UNAUTHENTICATED",
      );
    }
  }
  equal(touched, false);
});

dbTest(
  sealedDsnName,
  "Admin Governance sealed baseline: all 5 Admin routes fail closed before migration #13",
  async (pool) => {
    const gw = privateGw(pool);
    for (
      const [method, path, body] of [
        ["GET", "/api-v1-private/admin/seller-applications", undefined],
        [
          "PATCH",
          `/api-v1-private/admin/seller-applications/${ids.app2}`,
          { decision: "approved" },
        ],
        ["GET", "/api-v1-private/admin/users", undefined],
        [
          "PATCH",
          `/api-v1-private/admin/content/${ids.product1}/visibility`,
          { resource_type: "product", visible: false },
        ],
        ["GET", "/api-v1-private/admin/orders", undefined],
      ] as const
    ) {
      equal(
        (await call(gw, method, path, admin, 503, body)).payload.error.code,
        "SERVICE_UNAVAILABLE",
      );
    }
  },
);

dbTest(
  dsnName,
  "TC-ADMIN-02 (US1): queue FIFO pagination, atomic approve/reject + audit, idempotent repeat, conflict & 2-conn race",
  async (pool, other, observer) => {
    ok(observer);
    const gw1 = privateGw(pool);
    const gw2 = privateGw(other);
    const pub = publicGw(pool);

    // 1. Non-Admin roles denied (403 FORBIDDEN) on all 5 Admin routes.
    for (const nonAdmin of [buyerB, sellerA, roleless]) {
      equal(
        (await call(
          gw1,
          "GET",
          "/api-v1-private/admin/seller-applications",
          nonAdmin,
          403,
        )).payload.error.code,
        "FORBIDDEN",
      );
      equal(
        (await call(
          gw1,
          "PATCH",
          `/api-v1-private/admin/seller-applications/${ids.app2}`,
          nonAdmin,
          403,
          { decision: "approved" },
        )).payload.error.code,
        "FORBIDDEN",
      );
      equal(
        (await call(gw1, "GET", "/api-v1-private/admin/users", nonAdmin, 403))
          .payload.error.code,
        "FORBIDDEN",
      );
      equal(
        (await call(
          gw1,
          "PATCH",
          `/api-v1-private/admin/content/${ids.product1}/visibility`,
          nonAdmin,
          403,
          { resource_type: "product", visible: false },
        )).payload.error.code,
        "FORBIDDEN",
      );
      equal(
        (await call(gw1, "GET", "/api-v1-private/admin/orders", nonAdmin, 403))
          .payload.error.code,
        "FORBIDDEN",
      );
    }

    // 2. Queue FIFO pagination for status=pending (app2, app3 -> app4), no reviewed_by leaked.
    const q1 = await call(
      gw1,
      "GET",
      "/api-v1-private/admin/seller-applications?status=pending&limit=2",
      admin,
      200,
    );
    deepEqual(
      q1.payload.data.items.map((x: { id: string }) => x.id),
      [ids.app2, ids.app3],
    );
    ok(q1.payload.data.next_cursor);
    for (const item of q1.payload.data.items) {
      equal(Object.hasOwn(item, "reviewed_by"), false);
      equal(item.reviewed_at, null);
    }

    // Cross-status cursor rejected (400).
    equal(
      (await call(
        gw1,
        "GET",
        `/api-v1-private/admin/seller-applications?status=rejected&cursor=${
          encodeURIComponent(q1.payload.data.next_cursor)
        }`,
        admin,
        400,
      )).payload.error.code,
      "VALIDATION_ERROR",
    );

    const q2 = await call(
      gw1,
      "GET",
      `/api-v1-private/admin/seller-applications?status=pending&limit=2&cursor=${
        encodeURIComponent(q1.payload.data.next_cursor)
      }`,
      admin,
      200,
    );
    deepEqual(
      q2.payload.data.items.map((x: { id: string }) => x.id),
      [ids.app4],
    );
    equal(q2.payload.data.next_cursor, null);

    // 3. Atomic approval of app2 (Customer D -> role='seller', 1 shop, 1 audit_logs row).
    const approved = await call(
      gw1,
      "PATCH",
      `/api-v1-private/admin/seller-applications/${ids.app2}`,
      admin,
      200,
      { decision: "approved" },
    );
    equal(approved.payload.data.status, "approved");
    equal(approved.payload.data.customer_id, ids.customerD);
    ok(approved.payload.data.reviewed_at);
    equal(Object.hasOwn(approved.payload.data, "reviewed_by"), false);
    const approveReqId = approved.headers.get("X-Request-Id")!;

    const rolesD =
      await observer`select role from app.user_roles where user_id = ${ids.customerD}::uuid order by role`;
    deepEqual(rolesD.map((r) => r.role), ["customer", "seller"]);

    const shopsD =
      await observer`select id, name from app.shops where owner_id = ${ids.customerD}::uuid`;
    equal(shopsD.length, 1);
    equal(shopsD[0].name, "Tiem Ao Moi");

    const auditsApp2 =
      await observer`select actor_id, action, target_type, target_id, request_id from app.audit_logs where target_id = ${ids.app2}::uuid`;
    equal(auditsApp2.length, 1);
    deepEqual(auditsApp2[0], {
      actor_id: ids.admin,
      action: "approve_seller",
      target_type: "seller_application",
      target_id: ids.app2,
      request_id: approveReqId,
    });

    // Newly approved Customer D immediately accesses GET /seller/orders and public GET /shops/{id}!
    const sellerOrdersD = await call(
      gw1,
      "GET",
      "/api-v1-private/seller/orders",
      customerD,
      200,
    );
    deepEqual(sellerOrdersD.payload.data, { items: [], next_cursor: null });
    const pubShopD = await call(
      pub,
      "GET",
      `/api-v1-public/shops/${shopsD[0].id}`,
      new Headers(),
      200,
    );
    deepEqual(pubShopD.payload.data.shop, {
      id: shopsD[0].id,
      name: "Tiem Ao Moi",
    });

    // Idempotent repeat approve -> 200, STILL 1 audit row; opposite decision -> 409 APPLICATION_STATE_CONFLICT!
    await call(
      gw1,
      "PATCH",
      `/api-v1-private/admin/seller-applications/${ids.app2}`,
      admin,
      200,
      { decision: "approved" },
    );
    const [cntAfterRepeat] =
      await observer`select count(*)::int as c from app.audit_logs where target_id = ${ids.app2}::uuid`;
    equal(cntAfterRepeat.c, 1);

    equal(
      (await call(
        gw1,
        "PATCH",
        `/api-v1-private/admin/seller-applications/${ids.app2}`,
        admin,
        409,
        { decision: "rejected" },
      )).payload.error.code,
      "APPLICATION_STATE_CONFLICT",
    );

    // 4. Atomic rejection of app3 (Customer E -> NO seller role, NO shop, 1 reject_seller audit row).
    const rejected = await call(
      gw1,
      "PATCH",
      `/api-v1-private/admin/seller-applications/${ids.app3}`,
      admin,
      200,
      { decision: "rejected" },
    );
    equal(rejected.payload.data.status, "rejected");
    const rolesE =
      await observer`select role from app.user_roles where user_id = ${ids.customerE}::uuid`;
    deepEqual(rolesE.map((r) => r.role), ["customer"]);
    const shopsE =
      await observer`select id from app.shops where owner_id = ${ids.customerE}::uuid`;
    equal(shopsE.length, 0);
    const auditsApp3 =
      await observer`select action from app.audit_logs where target_id = ${ids.app3}::uuid`;
    deepEqual(auditsApp3.map((a) => a.action), ["reject_seller"]);

    // 5. Two-connection race on app4: approved vs rejected simultaneously -> 1x 200, 1x 409, 1 audit row!
    const sendDecision = (gw: Gateway, decision: "approved" | "rejected") =>
      gw(
        new Request(
          `https://fixture.invalid/api-v1-private/admin/seller-applications/${ids.app4}`,
          {
            method: "PATCH",
            headers: new Headers({
              Authorization: admin.get("Authorization")!,
              "Content-Type": "application/json",
            }),
            body: JSON.stringify({ decision }),
          },
        ),
      ).then(async (r) => ({ status: r.status, body: await r.json() }));

    const [rApprove, rReject] = await Promise.all([
      sendDecision(gw1, "approved"),
      sendDecision(gw2, "rejected"),
    ]);
    deepEqual([rApprove.status, rReject.status].sort(), [200, 409]);
    const loser = rApprove.status === 409 ? rApprove : rReject;
    equal(loser.body.error.code, "APPLICATION_STATE_CONFLICT");

    const auditsApp4 =
      await observer`select action from app.audit_logs where target_id = ${ids.app4}::uuid`;
    equal(auditsApp4.length, 1);
    if (rApprove.status === 200) {
      equal(auditsApp4[0].action, "approve_seller");
      const [shF] =
        await observer`select count(*)::int as c from app.shops where owner_id = ${ids.customerF}::uuid`;
      equal(shF.c, 1);
    } else {
      equal(auditsApp4[0].action, "reject_seller");
      const [shF] =
        await observer`select count(*)::int as c from app.shops where owner_id = ${ids.customerF}::uuid`;
      equal(shF.c, 0);
    }
  },
);

dbTest(
  dsnName,
  "TC-ADMIN-01 (US2): hide product & video atomically with single audit row, immediate public removal & cart unavailable",
  async (pool, _other, observer) => {
    ok(observer);
    const priv = privateGw(pool);
    const pub = publicGw(pool);

    // visible: true rejected with 400 VALIDATION_ERROR.
    equal(
      (await call(
        priv,
        "PATCH",
        `/api-v1-private/admin/content/${ids.product1}/visibility`,
        admin,
        400,
        { resource_type: "product", visible: true },
      )).payload.error.code,
      "VALIDATION_ERROR",
    );

    // Confirm product1 is visible before moderation.
    const beforeShop = await call(
      pub,
      "GET",
      `/api-v1-public/shops/${ids.shop1}`,
      new Headers(),
      200,
    );
    ok(
      beforeShop.payload.data.products.items.some((x: { id: string }) =>
        x.id === ids.product1
      ),
    );

    // Hide product1 -> 200 + 1 audit row.
    const hiddenProd = await call(
      priv,
      "PATCH",
      `/api-v1-private/admin/content/${ids.product1}/visibility`,
      admin,
      200,
      { resource_type: "product", visible: false },
    );
    deepEqual(hiddenProd.payload.data, {
      id: ids.product1,
      resource_type: "product",
      visible: false,
    });
    const prodAudits =
      await observer`select actor_id, action, target_type, target_id, request_id from app.audit_logs where target_id = ${ids.product1}::uuid`;
    equal(prodAudits.length, 1);
    deepEqual(prodAudits[0], {
      actor_id: ids.admin,
      action: "hide_content",
      target_type: "product",
      target_id: ids.product1,
      request_id: hiddenProd.headers.get("X-Request-Id")!,
    });

    // Immediately removed from public product detail, public shop page, and unavailable in cart!
    equal(
      (await call(
        pub,
        "GET",
        `/api-v1-public/products/${ids.product1}`,
        new Headers(),
        404,
      )).payload.error.code,
      "NOT_FOUND",
    );
    const afterShop = await call(
      pub,
      "GET",
      `/api-v1-public/shops/${ids.shop1}`,
      new Headers(),
      200,
    );
    equal(
      afterShop.payload.data.products.items.some((x: { id: string }) =>
        x.id === ids.product1
      ),
      false,
    );
    const sellerACart = await call(
      priv,
      "GET",
      "/api-v1-private/cart",
      sellerA,
      200,
    );
    const cartLine1 = sellerACart.payload.data.items.find((
      i: { product_id: string },
    ) => i.product_id === ids.product1);
    ok(cartLine1);
    equal(cartLine1.availability, "unavailable");
    equal(cartLine1.product, null);

    // Repeat hide product1 -> 200 idempotent, STILL 1 audit row!
    await call(
      priv,
      "PATCH",
      `/api-v1-private/admin/content/${ids.product1}/visibility`,
      admin,
      200,
      { resource_type: "product", visible: false },
    );
    const [prodAuditCnt] =
      await observer`select count(*)::int as c from app.audit_logs where target_id = ${ids.product1}::uuid`;
    equal(prodAuditCnt.c, 1);

    // Hide video1 -> 200 + 1 audit row; repeat -> still 1 audit row.
    const hiddenVid = await call(
      priv,
      "PATCH",
      `/api-v1-private/admin/content/${ids.video1}/visibility`,
      admin,
      200,
      { resource_type: "video", visible: false },
    );
    deepEqual(hiddenVid.payload.data, {
      id: ids.video1,
      resource_type: "video",
      visible: false,
    });
    const [vidRow] =
      await observer`select moderation_hidden_at from app.videos where id = ${ids.video1}::uuid`;
    ok(vidRow.moderation_hidden_at);

    await call(
      priv,
      "PATCH",
      `/api-v1-private/admin/content/${ids.video1}/visibility`,
      admin,
      200,
      { resource_type: "video", visible: false },
    );
    const [vidAuditCnt] =
      await observer`select count(*)::int as c from app.audit_logs where target_id = ${ids.video1}::uuid`;
    equal(vidAuditCnt.c, 1);

    // Nonexistent target -> 404 NOT_FOUND, 0 audit rows.
    const missingId = "60000000-0000-4000-8000-999999999999";
    equal(
      (await call(
        priv,
        "PATCH",
        `/api-v1-private/admin/content/${missingId}/visibility`,
        admin,
        404,
        { resource_type: "video", visible: false },
      )).payload.error.code,
      "NOT_FOUND",
    );
    const [missingCnt] =
      await observer`select count(*)::int as c from app.audit_logs where target_id = ${missingId}::uuid`;
    equal(missingCnt.c, 0);
  },
);

dbTest(
  dsnName,
  "R08 & Order Oversight (US3): GET /admin/users minimal projection & GET /admin/orders filtered without shipping/buyer_id",
  async (pool) => {
    const priv = privateGw(pool);

    // 1. GET /admin/users pagination & exact R08 projection (id, display_name, roles, created_at).
    const u1 = await call(
      priv,
      "GET",
      "/api-v1-private/admin/users?limit=4",
      admin,
      200,
    );
    equal(u1.payload.data.items.length, 4);
    ok(u1.payload.data.next_cursor);
    const allUsers = [...u1.payload.data.items];
    let nextUserCursor: string | null = u1.payload.data.next_cursor;
    while (nextUserCursor) {
      const page = await call(
        priv,
        "GET",
        `/api-v1-private/admin/users?limit=4&cursor=${
          encodeURIComponent(nextUserCursor)
        }`,
        admin,
        200,
      );
      allUsers.push(...page.payload.data.items);
      nextUserCursor = page.payload.data.next_cursor;
    }
    ok(allUsers.length >= 9);
    for (const user of allUsers) {
      deepEqual(Object.keys(user).sort(), [
        "created_at",
        "display_name",
        "id",
        "roles",
      ]);
      equal(Object.hasOwn(user, "email"), false);
    }
    const adminRow = allUsers.find((u) => u.id === ids.admin);
    deepEqual(adminRow.roles, ["admin"]);

    // 2. GET /admin/orders filtered & paginated with ZERO shipping or buyer_id.
    const oAll1 = await call(
      priv,
      "GET",
      "/api-v1-private/admin/orders?limit=2",
      admin,
      200,
    );
    equal(oAll1.payload.data.items.length, 2);
    ok(oAll1.payload.data.next_cursor);
    for (const ord of oAll1.payload.data.items) {
      deepEqual(Object.keys(ord).sort(), [
        "created_at",
        "currency",
        "id",
        "payment_method",
        "shop_id",
        "status",
        "total_amount",
      ]);
      equal(Object.hasOwn(ord, "shipping"), false);
      equal(Object.hasOwn(ord, "buyer_id"), false);
    }

    // Cross-filter cursor rejected (400 VALIDATION_ERROR).
    equal(
      (await call(
        priv,
        "GET",
        `/api-v1-private/admin/orders?status=pending&cursor=${
          encodeURIComponent(oAll1.payload.data.next_cursor)
        }`,
        admin,
        400,
      )).payload.error.code,
      "VALIDATION_ERROR",
    );

    const oFiltered = await call(
      priv,
      "GET",
      `/api-v1-private/admin/orders?status=pending&shop_id=${ids.shop1}`,
      admin,
      200,
    );
    equal(oFiltered.payload.data.items.length, 3);
    for (const ord of oFiltered.payload.data.items) {
      equal(ord.status, "pending");
      equal(ord.shop_id, ids.shop1);
    }
  },
);
