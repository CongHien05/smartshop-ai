import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import postgres from "postgres";
import { createAddressRouter } from "../../functions/_shared/addresses.ts";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import { withActorTransaction } from "../../functions/_shared/db.ts";
import { ids, requireActor, signedHeaders } from "../fixtures/sprint1_auth.ts";

// Production-RLS Address Edge test suite against migration 20261211150000_buyer_addresses_rls.sql
// and data-only addresses_access_fixture.sql (ZERO fixture roles, policies, or functions).
const dsnName = "SMARTSHOP_ADDRESS_ACCESS_DB_URL";
const sealedDsnName = "SMARTSHOP_ADDRESS_SEALED_DB_URL";
const cursor = await createCatalogCursor(
  crypto.getRandomValues(new Uint8Array(32)),
);
const addrId = (n: number) =>
  `90000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

const route = (pool: postgres.Sql) =>
  createAddressRouter({
    pool,
    authenticate: requireActor,
    cursor,
    maxBodyBytes: 2048,
    allowedOrigins: [],
  });
type Route = ReturnType<typeof route>;

const buyerA = await signedHeaders({ sub: ids.buyerA });
const buyerB = await signedHeaders({ sub: ids.buyerB });
const sellerB = await signedHeaders({
  sub: "10000000-0000-4000-8000-000000000003",
});
const verifiedB = await requireActor(buyerB);

async function call(
  router: Route,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  identity: Headers,
  status: number,
  input?: unknown,
) {
  const headers = new Headers(identity);
  headers.set("X-Actor-Id", ids.buyerA);
  headers.set("X-Role", "admin");
  if (input !== undefined) headers.set("Content-Type", "application/json");
  const response = await router(
    new Request(`https://fixture.invalid${path}`, {
      method,
      headers,
      body: input === undefined ? undefined : JSON.stringify(input),
    }),
  );
  const payload = await response.json();
  equal(
    response.status,
    status,
    `${method} ${path}: expected ${status}, got ${response.status} (${
      payload.error?.code ?? "success"
    })`,
  );
  equal(response.headers.get("Cache-Control"), "no-store");
  if (status >= 400) {
    equal(payload.error.request_id, response.headers.get("X-Request-Id"));
  }
  return payload;
}

Deno.test("Address JWT fixture: missing or forged bearer tokens fail before DB access", async () => {
  const router = route({} as postgres.Sql);
  const forged = await signedHeaders({ sub: ids.buyerA }, true);
  for (const headers of [new Headers(), forged]) {
    equal(
      (await call(router, "GET", "/addresses", headers, 401)).error.code,
      "UNAUTHENTICATED",
    );
    equal(
      (await call(router, "POST", "/addresses", headers, 401, {
        recipient_name: "Mẫu",
        recipient_phone: "0900000000",
        address_text: "Địa chỉ",
      })).error.code,
      "UNAUTHENTICATED",
    );
    equal(
      (await call(router, "PATCH", `/addresses/${addrId(1)}`, headers, 401, {
        address_text: "Mới",
      })).error.code,
      "UNAUTHENTICATED",
    );
  }
});

function dbTest(
  envVar: string,
  name: string,
  run: (pool: postgres.Sql) => Promise<void>,
) {
  Deno.test({
    name,
    ignore:
      Deno.permissions.querySync({ name: "env", variable: envVar }).state !==
        "granted",
    async fn() {
      let url: URL;
      try {
        url = new URL(Deno.env.get(envVar) ?? "");
      } catch {
        throw new Error(`Missing disposable Address test DB (${envVar}).`);
      }
      if (
        url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
        url.pathname !== "/smartshop_catalog_test" ||
        url.username !== "app_runtime" || !url.port || !url.password ||
        url.search || url.hash
      ) {
        throw new Error(`Invalid disposable Address test DB (${envVar}).`);
      }
      const pool = postgres(url.href, {
        max: 1,
        prepare: false,
        ssl: false,
        fetch_types: false,
        debug: false,
        onnotice: () => {},
      });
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
        await run(pool);
      } finally {
        await pool.end({ timeout: 2 });
      }
    },
  });
}

dbTest(
  sealedDsnName,
  "Address sealed baseline: all 3 routes fail closed before Addresses migration",
  async (pool) => {
    const router = route(pool);
    for (
      const response of [
        await call(router, "GET", "/addresses", buyerA, 503),
        await call(router, "POST", "/addresses", buyerA, 503, {
          recipient_name: "Mẫu",
          recipient_phone: "0900000000",
          address_text: "Địa chỉ",
        }),
        await call(router, "PATCH", `/addresses/${addrId(1)}`, buyerA, 503, {
          address_text: "Mới",
        }),
      ]
    ) {
      equal(response.error.code, "SERVICE_UNAVAILABLE");
      equal(JSON.stringify(response).includes("list_own_addresses"), false);
      equal(JSON.stringify(response).includes("create_address"), false);
      equal(JSON.stringify(response).includes("update_address"), false);
    }
  },
);

dbTest(
  dsnName,
  "Address production RLS: Buyer A/B isolation, Seller-as-Buyer, Admin and roleless denied",
  async (pool) => {
    const router = route(pool);
    const { data: listA } = await call(
      router,
      "GET",
      "/addresses",
      buyerA,
      200,
    );
    deepEqual(
      listA.items.map(({ id }: { id: string }) => id),
      [addrId(3), addrId(2), addrId(1)],
    );
    equal(listA.next_cursor, null);
    deepEqual(Object.keys(listA.items[0]).sort(), [
      "address_text",
      "id",
      "recipient_name",
      "recipient_phone",
    ]);
    equal(JSON.stringify(listA).includes(ids.buyerA), false);
    equal(JSON.stringify(listA).includes("sort_value"), false);

    const { data: listB } = await call(
      router,
      "GET",
      "/addresses",
      buyerB,
      200,
    );
    deepEqual(
      listB.items.map(({ id }: { id: string }) => id),
      [addrId(11)],
    );

    // Seller B has no addresses and must NOT see Buyer A/B addresses.
    deepEqual((await call(router, "GET", "/addresses", sellerB, 200)).data, {
      items: [],
      next_cursor: null,
    });

    // Cross-owner PATCH returns 404 NOT_FOUND and leaves Buyer B untouched.
    equal(
      (await call(router, "PATCH", `/addresses/${addrId(11)}`, buyerA, 404, {
        recipient_name: "Hijack",
      })).error.code,
      "NOT_FOUND",
    );
    equal(
      (await call(router, "GET", "/addresses", buyerB, 200)).data.items[0]
        .recipient_name,
      "Trần Thị B",
    );

    // Admin (even with forged user_metadata) and roleless user get 403 FORBIDDEN.
    const admin = await signedHeaders({
      sub: ids.admin,
      user_metadata: { role: "customer" },
    });
    equal(
      (await call(router, "GET", "/addresses", admin, 403)).error.code,
      "FORBIDDEN",
    );
    equal(
      (await call(router, "POST", "/addresses", admin, 403, {
        recipient_name: "Admin",
        recipient_phone: "0900000000",
        address_text: "Forbidden",
      })).error.code,
      "FORBIDDEN",
    );
    const roleless = await signedHeaders({
      sub: "30000000-0000-4000-8000-000000000002",
    });
    equal(
      (await call(router, "GET", "/addresses", roleless, 403)).error.code,
      "FORBIDDEN",
    );
  },
);

dbTest(
  dsnName,
  "Address production RLS: keyset pagination retains microseconds and rejects tampered/cross-route cursors",
  async (pool) => {
    const router = route(pool);
    const { data: p1 } = await call(
      router,
      "GET",
      "/addresses?limit=1",
      buyerA,
      200,
    );
    ok(p1.next_cursor);
    const { data: p2 } = await call(
      router,
      "GET",
      `/addresses?limit=1&cursor=${p1.next_cursor}`,
      buyerA,
      200,
    );
    ok(p2.next_cursor);
    const { data: p3 } = await call(
      router,
      "GET",
      `/addresses?limit=1&cursor=${p2.next_cursor}`,
      buyerA,
      200,
    );
    deepEqual(
      [...p1.items, ...p2.items, ...p3.items].map(({ id }) => id),
      [addrId(3), addrId(2), addrId(1)],
    );
    equal(p3.next_cursor, null);

    // Tampered cursor -> 400 VALIDATION_ERROR.
    const tampered = `${p1.next_cursor[0] === "A" ? "B" : "A"}${
      p1.next_cursor.slice(1)
    }`;
    equal(
      (await call(
        router,
        "GET",
        `/addresses?cursor=${tampered}`,
        buyerA,
        400,
      )).error.code,
      "VALIDATION_ERROR",
    );

    // Cross-route cursor issued for categories -> 400 VALIDATION_ERROR.
    const foreignCursor = await cursor.issue(
      "categories:v1:name-c-asc,id-asc",
      [
        "A",
        addrId(1),
      ],
    );
    equal(
      (await call(
        router,
        "GET",
        `/addresses?cursor=${foreignCursor}`,
        buyerA,
        400,
      )).error.code,
      "VALIDATION_ERROR",
    );
  },
);

dbTest(
  dsnName,
  "Address production RLS: POST creates 201 and PATCH updates partial fields cleanly",
  async (pool) => {
    const router = route(pool);
    const { data: created } = await call(
      router,
      "POST",
      "/addresses",
      sellerB,
      201,
      {
        recipient_name: "Lê Văn C",
        recipient_phone: "+84 912-345-678",
        address_text: "12 Đường Hai Bà Trưng, Q1",
      },
    );
    deepEqual(Object.keys(created).sort(), [
      "address_text",
      "id",
      "recipient_name",
      "recipient_phone",
    ]);
    equal(created.recipient_name, "Lê Văn C");

    const { data: patched } = await call(
      router,
      "PATCH",
      `/addresses/${created.id}`,
      sellerB,
      200,
      { address_text: "34 Đường Hai Bà Trưng, Q1" },
    );
    deepEqual(patched, {
      ...created,
      address_text: "34 Đường Hai Bà Trưng, Q1",
    });

    // Nonexistent UUID -> 404 NOT_FOUND.
    equal(
      (await call(router, "PATCH", `/addresses/${addrId(99)}`, sellerB, 404, {
        recipient_name: "Ghost",
      })).error.code,
      "NOT_FOUND",
    );
  },
);

dbTest(
  dsnName,
  "Address production RLS: rejects empty PATCH, unknown fields, invalid phone/UUID, and DELETE route",
  async (pool) => {
    const router = route(pool);
    equal(
      (await call(router, "PATCH", `/addresses/${addrId(1)}`, buyerA, 400, {}))
        .error.code,
      "VALIDATION_ERROR",
    );
    equal(
      (await call(router, "PATCH", `/addresses/${addrId(1)}`, buyerA, 400, {
        customer_id: ids.buyerB,
      })).error.code,
      "VALIDATION_ERROR",
    );
    equal(
      (await call(router, "PATCH", "/addresses/not-a-uuid", buyerA, 400)).error
        .code,
      "VALIDATION_ERROR",
    );
    equal(
      (await call(router, "POST", "/addresses", buyerA, 400, {
        recipient_name: "Mẫu",
        recipient_phone: "abc",
        address_text: "Địa chỉ",
      })).error.code,
      "VALIDATION_ERROR",
    );
    // DELETE /addresses/{id} is outside P0 contract -> 404 NOT_FOUND.
    equal(
      (await call(router, "DELETE", `/addresses/${addrId(1)}`, buyerA, 404))
        .error.code,
      "NOT_FOUND",
    );
  },
);

dbTest(
  dsnName,
  "Address production RLS: post-write rollback reverts state and clears context",
  async (pool) => {
    const router = route(pool);
    const before = (await call(router, "GET", "/addresses", buyerB, 200)).data;
    await rejects(() =>
      withActorTransaction(pool, verifiedB, async (sql) => {
        await sql`select app.create_address('Temp', '0901111111', 'Temp St')`;
        const [res] = await sql<{ count: number }[]>`
          select jsonb_array_length(app.list_own_addresses(20, null, null)) as count
        `;
        equal(res.count, 2);
        await sql`select 1 / 0`;
      }), { sqlState: "22012" });
    deepEqual(
      (await call(router, "GET", "/addresses", buyerB, 200)).data,
      before,
    );
  },
);

dbTest(
  dsnName,
  "Address production RLS: runtime ACL, EXECUTE allowlist and zero fixture roles",
  async (pool) => {
    const [acl] = await pool`
      select
        exists (select 1 from pg_roles where rolname in ('cart_local_executor', 'catalog_test_reader')) as has_fixture_roles,
        has_any_column_privilege(current_user, 'app.addresses', 'SELECT, INSERT, UPDATE') as direct_addr,
        has_table_privilege(current_user, 'app.addresses', 'DELETE') as direct_del,
        has_table_privilege('app_writer', 'app.addresses', 'DELETE') as writer_del,
        has_column_privilege('app_writer', 'app.addresses', 'customer_id', 'UPDATE') as writer_upd_owner,
        has_function_privilege('public', 'app.create_address(text,text,text)', 'EXECUTE') as pub_exec,
        has_function_privilege('anon', 'app.list_own_addresses(integer,timestamptz,uuid)', 'EXECUTE') as anon_exec,
        pg_has_role(current_user, 'app_writer', 'SET') as can_set_writer
    `;
    deepEqual({ ...acl }, {
      has_fixture_roles: false,
      direct_addr: false,
      direct_del: false,
      writer_del: false,
      writer_upd_owner: false,
      pub_exec: false,
      anon_exec: false,
      can_set_writer: false,
    });
    await rejects(async () => {
      await pool`select app.list_own_addresses(20, null, null)`;
    }, { code: "P0C02" });
  },
);
