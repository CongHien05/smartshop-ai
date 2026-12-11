import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import postgres from "postgres";
import { createCartRouter } from "../../functions/_shared/cart.ts";
import { withActorTransaction } from "../../functions/_shared/db.ts";
import { ids, requireActor, signedHeaders } from "../fixtures/sprint1_auth.ts";

// Production-RLS Cart Edge test suite against migration 20261211140000_buyer_cart_rls.sql
// and data-only cart_access_fixture.sql (ZERO fixture roles, policies, or functions).
const dsnName = "SMARTSHOP_CART_ACCESS_DB_URL";
const sealedDsnName = "SMARTSHOP_CART_SEALED_DB_URL";
const product = (n: number) =>
  `40000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const route = (pool: postgres.Sql) =>
  createCartRouter({
    pool,
    authenticate: requireActor,
    maxBodyBytes: 1024,
    allowedOrigins: [],
  });
type Route = ReturnType<typeof route>;
const buyerA = await signedHeaders({ sub: ids.buyerA });
const buyerB = await signedHeaders({ sub: ids.buyerB });
const verifiedA = await requireActor(buyerA);

async function call(
  router: Route,
  method: "GET" | "PUT",
  identity: Headers,
  status: number,
  input?: unknown,
) {
  const headers = new Headers(identity);
  headers.set("X-Actor-Id", ids.buyerA);
  headers.set("X-Role", "admin");
  if (input !== undefined) headers.set("Content-Type", "application/json");
  const response = await router(
    new Request("https://fixture.invalid/cart", {
      method,
      headers,
      body: input === undefined ? undefined : JSON.stringify(input),
    }),
  );
  const payload = await response.json();
  equal(
    response.status,
    status,
    `${method} /cart: expected ${status}, got ${response.status} (${
      payload.error?.code ?? "success"
    })`,
  );
  equal(response.headers.get("Cache-Control"), "no-store");
  if (status !== 200) {
    equal(payload.error.request_id, response.headers.get("X-Request-Id"));
  }
  return payload;
}

Deno.test("Cart JWT fixture: missing or forged bearer tokens fail before DB access", async () => {
  const router = route({} as postgres.Sql);
  const forged = await signedHeaders({ sub: ids.buyerA }, true);
  for (const headers of [new Headers(), forged]) {
    equal(
      (await call(router, "GET", headers, 401)).error.code,
      "UNAUTHENTICATED",
    );
    equal(
      (await call(router, "PUT", headers, 401, {
        product_id: product(3),
        quantity: 1,
      })).error.code,
      "UNAUTHENTICATED",
    );
  }
});

function dbTest(
  envVar: string,
  name: string,
  run: (pool: postgres.Sql, other: postgres.Sql) => Promise<void>,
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
        throw new Error(`Missing disposable Cart test DB (${envVar}).`);
      }
      if (
        url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
        url.pathname !== "/smartshop_catalog_test" ||
        url.username !== "app_runtime" || !url.port || !url.password ||
        url.search || url.hash
      ) {
        throw new Error(`Invalid disposable Cart test DB (${envVar}).`);
      }
      const open = () =>
        postgres(url.href, {
          max: 1,
          prepare: false,
          ssl: false,
          fetch_types: false,
          debug: false,
          onnotice: () => {},
        });
      const pool = open();
      const other = open();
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
        await run(pool, other);
      } finally {
        await Promise.all([
          pool.end({ timeout: 2 }),
          other.end({ timeout: 2 }),
        ]);
      }
    },
  });
}

dbTest(
  sealedDsnName,
  "Cart sealed baseline: both routes fail closed before Buyer Cart migration",
  async (pool) => {
    const router = route(pool);
    for (
      const response of [
        await call(router, "GET", buyerA, 503),
        await call(router, "PUT", buyerA, 503, {
          product_id: product(1),
          quantity: 4,
        }),
      ]
    ) {
      equal(response.error.code, "SERVICE_UNAVAILABLE");
      equal(JSON.stringify(response).includes("cart_has_buyer_access"), false);
    }
  },
);

dbTest(
  dsnName,
  "Cart production RLS: Buyer A reads A, B cannot access A, Admin and roleless denied",
  async (pool) => {
    const router = route(pool);
    const { data } = await call(router, "GET", buyerA, 200);
    deepEqual(
      data.items.map(({ product_id }: { product_id: string }) => product_id),
      [product(1), product(5)],
    );
    const publicItem = data.items[0];
    deepEqual(Object.keys(publicItem).sort(), [
      "availability",
      "id",
      "product",
      "product_id",
      "quantity",
      "shop_id",
    ]);
    deepEqual(Object.keys(publicItem.product).sort(), [
      "category_id",
      "id",
      "in_stock",
      "name",
      "price_amount",
      "shop_id",
      "thumbnail_url",
    ]);
    equal(JSON.stringify(data).includes(ids.buyerA), false);
    equal(JSON.stringify(data).includes("storage_path"), false);

    deepEqual((await call(router, "GET", buyerB, 200)).data, { items: [] });
    deepEqual(
      (await call(router, "PUT", buyerB, 200, {
        product_id: product(1),
        quantity: 0,
      })).data,
      { items: [] },
    );
    deepEqual((await call(router, "GET", buyerA, 200)).data, data);

    const admin = await signedHeaders({
      sub: ids.admin,
      user_metadata: { role: "customer" },
    });
    equal((await call(router, "GET", admin, 403)).error.code, "FORBIDDEN");
    equal(
      (await call(router, "PUT", admin, 403, {
        product_id: product(1),
        quantity: 1,
      })).error.code,
      "FORBIDDEN",
    );

    const roleless = await signedHeaders({
      sub: "30000000-0000-4000-8000-000000000002",
    });
    equal((await call(router, "GET", roleless, 403)).error.code, "FORBIDDEN");
  },
);

dbTest(
  dsnName,
  "Cart production RLS: multi-seller cart, absolute quantity and idempotent replay",
  async (pool) => {
    const router = route(pool);
    const put = (productId: string, quantity: number) =>
      call(router, "PUT", buyerA, 200, { product_id: productId, quantity });

    const added = (await put(product(3), 3)).data.items.find((
      item: { product_id: string },
    ) => item.product_id === product(3));
    equal(added.quantity, 3);
    const updated = (await put(product(3), 7)).data.items.find((
      item: { product_id: string },
    ) => item.product_id === product(3));
    deepEqual(updated, { ...added, quantity: 7 });
    deepEqual(
      (await put(product(3), 7)).data,
      (await call(router, "GET", buyerA, 200)).data,
    );

    // Multi-seller cart: add Seller B product(10) from shop 3 alongside Shop 1 items.
    const multi = await put(product(10), 2);
    const shops = new Set(
      multi.data.items.map(({ shop_id }: { shop_id: string }) => shop_id),
    );
    equal(shops.size, 2);

    const removed3 = await put(product(3), 0);
    ok(
      removed3.data.items.every((item: { product_id: string }) =>
        item.product_id !== product(3)
      ),
    );
    deepEqual(await put(product(3), 0), removed3);
    await put(product(10), 0);
  },
);

dbTest(
  dsnName,
  "Cart production RLS: rejects unavailable products and lets Buyer remove hidden line",
  async (pool) => {
    const router = route(pool);
    for (const n of [4, 5, 6, 7, 8, 9, 99]) {
      equal(
        (await call(router, "PUT", buyerA, 409, {
          product_id: product(n),
          quantity: 2,
        })).error.code,
        "PRODUCT_UNAVAILABLE",
      );
    }
    const hidden = (await call(router, "GET", buyerA, 200)).data.items.find((
      item: { product_id: string },
    ) => item.product_id === product(5));
    equal(hidden.product, null);
    equal(hidden.availability, "unavailable");
    const removed = await call(router, "PUT", buyerA, 200, {
      product_id: product(5),
      quantity: 0,
    });
    ok(
      removed.data.items.every((item: { product_id: string }) =>
        item.product_id !== product(5)
      ),
    );
  },
);

dbTest(
  dsnName,
  "Cart production RLS: represents public zero-stock items and exact bigint price",
  async (pool) => {
    const router = route(pool);
    const { data } = await call(router, "PUT", buyerA, 200, {
      product_id: product(2),
      quantity: 1,
    });
    const item = data.items.find(({ product_id }: { product_id: string }) =>
      product_id === product(2)
    );
    equal(item.availability, "out_of_stock");
    equal(item.product.in_stock, false);
    equal(item.product.price_amount, "9223372036854775807");
    await call(router, "PUT", buyerA, 200, {
      product_id: product(2),
      quantity: 0,
    });
  },
);

dbTest(
  dsnName,
  "Cart production RLS: rejects invalid quantity, SQL metacharacters and forged ownership fields",
  async (pool) => {
    const router = route(pool);
    const before = (await call(router, "GET", buyerA, 200)).data;
    for (
      const input of [
        ...[-1, 1.5, 2147483648, "2", null].map((quantity) => ({
          product_id: product(1),
          quantity,
        })),
        { product_id: "invalid'_%", quantity: 2 },
        { product_id: product(1), quantity: 0, buyer_id: ids.buyerA },
      ]
    ) {
      equal(
        (await call(router, "PUT", buyerB, 400, input)).error.code,
        "VALIDATION_ERROR",
      );
    }
    deepEqual((await call(router, "GET", buyerA, 200)).data, before);
  },
);

dbTest(
  dsnName,
  "Cart production RLS: concurrent first writes create one parent and one line",
  async (pool, other) => {
    const body = { product_id: product(3), quantity: 4 };
    const [a, b] = await Promise.all([
      call(route(pool), "PUT", buyerB, 200, body),
      call(route(other), "PUT", buyerB, 200, body),
    ]);
    deepEqual(a.data, b.data);
    equal(a.data.items.length, 1);
    equal(a.data.items[0].quantity, 4);
    await call(route(pool), "PUT", buyerB, 200, { ...body, quantity: 0 });
  },
);

dbTest(
  dsnName,
  "Cart production RLS: parallel PUT waits for parent cart lock on different product",
  async (pool, other) => {
    const [{ pid: otherPid }] = await other`select pg_backend_pid() as pid`;
    let pending: Promise<unknown> | undefined;
    try {
      await withActorTransaction(pool, verifiedA, async (sql) => {
        await sql`select app.set_cart_quantity(${product(1)}::uuid, 3)`;
        pending = call(route(other), "PUT", buyerA, 200, {
          product_id: product(3),
          quantity: 5,
        });
        void pending.catch(() => {});
        for (let attempt = 0; attempt < 40; attempt++) {
          const [wait] = await sql<{ blocked: boolean }[]>`
            select pg_backend_pid() = any(pg_blocking_pids(${otherPid})) as blocked
          `;
          if (wait.blocked) return;
          await new Promise((done) => setTimeout(done, 25));
        }
        throw new Error(
          "Second runtime session did not wait on the Cart parent lock.",
        );
      });
    } finally {
      await pending;
    }
    const { data } = await call(route(pool), "GET", buyerA, 200);
    equal(
      data.items.find(({ product_id }: { product_id: string }) =>
        product_id === product(1)
      ).quantity,
      3,
    );
    equal(
      data.items.find(({ product_id }: { product_id: string }) =>
        product_id === product(3)
      ).quantity,
      5,
    );
    await call(route(pool), "PUT", buyerA, 200, {
      product_id: product(3),
      quantity: 0,
    });
  },
);

dbTest(
  dsnName,
  "Cart production RLS: post-write failure rolls back and clears context",
  async (pool) => {
    const router = route(pool);
    const before = (await call(router, "GET", buyerA, 200)).data;
    await rejects(() =>
      withActorTransaction(pool, verifiedA, async (sql) => {
        await sql`select app.set_cart_quantity(${product(3)}::uuid, 10)`;
        const [result] = await sql<{ present: boolean }[]>`
          select (app.read_own_cart() -> 'items') @> jsonb_build_array(jsonb_build_object('product_id', ${
          product(3)
        }::text)) as present
        `;
        equal(result.present, true);
        await sql`select 1 / 0`;
      }), { sqlState: "22012" });
    deepEqual((await call(router, "GET", buyerA, 200)).data, before);
    deepEqual((await call(router, "GET", buyerB, 200)).data, { items: [] });
  },
);

dbTest(
  dsnName,
  "Cart production RLS: runtime ACL, EXECUTE allowlist, default privileges and zero fixture roles",
  async (pool) => {
    const [acl] = await pool`
      select
        exists (select 1 from pg_roles where rolname in ('cart_local_executor', 'catalog_test_reader')) as has_fixture_roles,
        has_any_column_privilege(current_user, 'app.user_roles', 'SELECT') as roles,
        has_any_column_privilege(current_user, 'app.carts', 'SELECT, INSERT, UPDATE') as carts,
        has_any_column_privilege(current_user, 'app.cart_items', 'SELECT, INSERT, UPDATE') as lines,
        has_table_privilege(current_user, 'app.cart_items', 'DELETE') as can_delete,
        has_any_column_privilege(current_user, 'app.products', 'SELECT') as products,
        has_function_privilege(current_user, 'app.cart_writer_buyer_id()', 'EXECUTE') as helper,
        has_function_privilege('public', 'app.set_cart_quantity(uuid,integer)', 'EXECUTE') as pub_exec,
        has_function_privilege('anon', 'app.set_cart_quantity(uuid,integer)', 'EXECUTE') as anon_exec,
        pg_has_role(current_user, 'app_writer', 'SET') as can_set_writer,
        pg_has_role(current_user, 'app_owner', 'SET') as can_set_owner,
        (select count(*)::int from pg_default_acl
         where defaclrole = 'app_writer'::regrole and defaclnamespace = 0 and defaclobjtype = 'f') as writer_default_fn_acl
    `;
    deepEqual({ ...acl }, {
      has_fixture_roles: false,
      roles: false,
      carts: false,
      lines: false,
      can_delete: false,
      products: false,
      helper: false,
      pub_exec: false,
      anon_exec: false,
      can_set_writer: false,
      can_set_owner: false,
      writer_default_fn_acl: 1,
    });
    await rejects(async () => {
      await pool`select app.read_own_cart()`;
    }, { code: "P0C02" });
  },
);
