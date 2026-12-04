import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import postgres from "postgres";
import { createPublicCatalogHandlers } from "../../functions/_shared/catalog_access.ts";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import type { TransactionQuery } from "../../functions/_shared/db.ts";
import { createRouter } from "../../functions/_shared/router.ts";

const dsnName = "SMARTSHOP_CATALOG_RUNTIME_DB_URL";
const enabled =
  Deno.permissions.querySync({ name: "env", variable: dsnName }).state ===
    "granted";
const cursor = await createCatalogCursor(
  crypto.getRandomValues(new Uint8Array(32)),
);
const product = (n: number) =>
  `40000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const category = (n: number) => `30000000-0000-4000-8000-00000000000${n}`;
const image = (n: number) =>
  `50000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const shopOwner = "10000000-0000-4000-8000-000000000001";

function runtimeTest(name: string, run: (pool: postgres.Sql) => Promise<void>) {
  Deno.test({
    name: `catalog app_runtime ${name}`,
    ignore: !enabled,
    async fn() {
      let url: URL;
      try {
        url = new URL(Deno.env.get(dsnName) ?? "");
      } catch {
        throw new Error("Missing isolated public catalog runtime DSN.");
      }
      if (
        url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
        url.pathname !== "/smartshop_catalog_test" ||
        url.username !== "app_runtime" || !url.port || !url.password ||
        url.search || url.hash
      ) {
        throw new Error("Invalid isolated public catalog runtime target.");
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
        const [login] =
          await pool`select session_user::text as login, current_user::text as effective`;
        deepEqual({ ...login }, {
          login: "app_runtime",
          effective: "app_runtime",
        });
        await run(pool);
      } finally {
        await pool.end({ timeout: 2 });
      }
    },
  });
}

function router(pool: postgres.Sql, withFixtureSigner = true) {
  const signImage = withFixtureSigner
    ? (productId: string, imageId: string) => {
      ok([product(1), product(2), product(3)].includes(productId));
      ok([image(1), image(2), image(3), image(11)].includes(imageId));
      return Promise.resolve(`https://fixture.invalid/images/${imageId}`);
    }
    : undefined;
  return createRouter({
    surface: "public",
    maxBodyBytes: 8192,
    allowedOrigins: [],
    handlers: createPublicCatalogHandlers({ pool, cursor, signImage }),
  });
}

async function response(
  route: ReturnType<typeof router>,
  path: string,
  status = 200,
) {
  const result = await route(
    new Request(`https://fixture.invalid${path}`, {
      headers: {
        "X-Actor-Id": shopOwner,
        "X-Actor-Kind": "authenticated",
        "X-Role": "admin",
      },
    }),
  );
  equal(result.status, status, path);
  equal(result.headers.get("Cache-Control"), "no-store");
  const body = await result.json();
  equal(JSON.stringify(body).includes("fixture-private-path"), false);
  equal(JSON.stringify(body).includes(shopOwner), false);
  if (status !== 200) {
    equal(body.error.request_id, result.headers.get("X-Request-Id"));
  }
  return body;
}

runtimeTest(
  "ALLOW categories with only active rows and exact projection",
  async (pool) => {
    const route = router(pool);
    const { data: first } = await response(route, "/categories?limit=2");
    deepEqual(first.items, [
      { id: category(1), name: "A", slug: "a-first" },
      { id: category(3), name: "A", slug: "a-second" },
    ]);
    ok(first.next_cursor);
    const { data: second } = await response(
      route,
      `/categories?limit=2&cursor=${first.next_cursor}`,
    );
    deepEqual(second, {
      items: [{ id: category(2), name: "B", slug: "b" }],
      next_cursor: null,
    });
  },
);

runtimeTest(
  "ALLOW product list, filter, exact bigint and timestamp pagination",
  async (pool) => {
    const route = router(pool);
    const { data: first } = await response(route, "/products?limit=1");
    const { data: second } = await response(
      route,
      `/products?limit=1&cursor=${first.next_cursor}`,
    );
    const { data: third } = await response(
      route,
      `/products?limit=1&cursor=${second.next_cursor}`,
    );
    deepEqual(
      [...first.items, ...second.items, ...third.items].map(({ id }) => id),
      [product(3), product(2), product(1)],
    );
    equal(third.next_cursor, null);
    const { data: { items } } = await response(
      route,
      `/products?q=%20sHIRT%20&category_id=${
        category(1)
      }&min_price=9223372036854775806`,
    );
    equal(items[0].price_amount, "9223372036854775807");
    equal(items[0].in_stock, false);
    equal(items.length, 1);
    deepEqual(Object.keys(items[0]).sort(), [
      "category_id",
      "id",
      "in_stock",
      "name",
      "price_amount",
      "shop_id",
      "thumbnail_url",
    ]);
    const changed = await response(
      route,
      `/products?q=bag&cursor=${first.next_cursor}`,
      400,
    );
    equal(changed.error.code, "VALIDATION_ERROR");
  },
);

runtimeTest(
  "ALLOW public detail and only its ordered images using a fixture signer",
  async (pool) => {
    const route = router(pool);
    const { data } = await response(route, `/products/${product(1)}`);
    deepEqual(Object.keys(data).sort(), [
      "attributes",
      "category_id",
      "description",
      "id",
      "images",
      "in_stock",
      "name",
      "price_amount",
      "shop_id",
      "thumbnail_url",
    ]);
    deepEqual(data.images, [
      {
        id: image(1),
        position: 0,
        url: `https://fixture.invalid/images/${image(1)}`,
      },
      {
        id: image(11),
        position: 1,
        url: `https://fixture.invalid/images/${image(11)}`,
      },
    ]);
    equal(data.thumbnail_url, data.images[0].url);
  },
);

runtimeTest(
  "DENY non-public product detail and malformed UUID",
  async (pool) => {
    const route = router(pool);
    for (const id of [4, 5, 6, 7, 8, 9, 99]) {
      equal(
        (await response(route, `/products/${product(id)}`, 404)).error.code,
        "NOT_FOUND",
      );
    }
    equal(
      (await response(route, "/products/invalid", 400)).error.code,
      "VALIDATION_ERROR",
    );
  },
);

runtimeTest("DENY image signing without an approved adapter", async (pool) => {
  const route = router(pool, false);
  const { data } = await response(route, "/products");
  ok(data.items.length > 0);
  ok(
    data.items.every((item: { thumbnail_url: unknown }) =>
      item.thumbnail_url === null
    ),
  );
  equal(
    (await response(route, `/products/${product(1)}`, 503)).error.code,
    "MEDIA_UNAVAILABLE",
  );
});

runtimeTest(
  "DENY missing, malformed or forged private identity context",
  async (pool) => {
    async function visible(sql: TransactionQuery) {
      const [counts] =
        await sql`select (select count(id)::int from app.categories) as categories,
                                    (select count(id)::int from app.public_catalog_products) as products`;
      deepEqual({ ...counts }, { categories: 0, products: 0 });
    }
    await visible(pool);
    for (
      const [kind, id] of [
        ["authenticated", shopOwner],
        ["admin", shopOwner],
        ["guest", shopOwner],
        ["guest", "invalid"],
        ["authenticated", ""],
      ]
    ) {
      await pool.begin(async (sql) => {
        await sql`select set_config('app.actor_kind', ${kind}, true), set_config('app.actor_id', ${id}, true)`;
        await visible(sql);
      });
    }
    const poisoned = new Error("rollback context");
    await rejects(() =>
      pool.begin(async (sql) => {
        await sql`select set_config('app.actor_kind', 'guest', true), set_config('app.actor_id', '', true)`;
        const rows = await sql`select id from app.categories`;
        equal(rows.length, 3);
        throw poisoned;
      }), (error) => error === poisoned);
    await visible(pool);
  },
);

runtimeTest(
  "DENY private columns, direct table access, writes and role escalation",
  async (pool) => {
    const denied = [
      "select is_active from app.categories",
      "select created_at from app.categories",
      "select id from app.products",
      "select owner_id from app.shops",
      "select storage_path from app.product_images",
      "select user_id from app.user_roles",
      "select id from app.audit_logs",
      "select id from auth.users",
      "select id from app.orders",
      "insert into app.categories(name, slug) values ('Unexpected', 'unexpected')",
      "update app.categories set name = 'Unexpected'",
      "delete from app.categories",
      "select id from app.categories for update",
      "set local role app_owner",
      "set local role app_writer",
      "set local role app_catalog_reader",
    ];
    for (const sqlText of denied) {
      await rejects(
        () =>
          pool.begin(async (sql) => {
            await sql`select set_config('app.actor_kind', 'guest', true), set_config('app.actor_id', '', true)`;
            await sql.unsafe(sqlText);
          }),
        { code: "42501" },
        sqlText,
      );
    }
    // The join view rejects writes even before consulting its absent write ACL.
    await rejects(async () => {
      await pool`update app.public_catalog_products set name = 'Unexpected'`;
    }, { code: "55000" });
  },
);

runtimeTest(
  "ACL matches column allowlist and preserves 15 runtime and 16 writer barriers",
  async (pool) => {
    const granted = await pool`
    select c.relname || '.' || a.attname as name from pg_class c join pg_attribute a on a.attrelid = c.oid
    where c.relnamespace = 'app'::regnamespace and c.relkind in ('r', 'v') and a.attnum > 0 and not a.attisdropped
      and has_column_privilege(current_user, c.oid, a.attnum, 'SELECT') order by 1
  `;
    deepEqual(granted.map(({ name }) => name), [
      "categories.id",
      "categories.name",
      "categories.slug",
      ...[
        "attributes",
        "category_id",
        "created_at",
        "description",
        "id",
        "images",
        "in_stock",
        "name",
        "price_amount",
        "shop_id",
      ]
        .map((column) => `public_catalog_products.${column}`),
    ]);
    const [guard] = await pool`
    select count(*) filter (where 'app_runtime'::regrole::oid = any(p.polroles))::int as runtime,
           count(*) filter (where 'app_writer'::regrole::oid = any(p.polroles))::int as writer
    from pg_policy p join pg_class c on c.oid = p.polrelid
    where c.relnamespace = 'app'::regnamespace and c.relrowsecurity
      and p.polname = 't013_pending_verified_context' and p.polcmd = '*' and not p.polpermissive
      and pg_get_expr(p.polqual, p.polrelid) = 'false' and pg_get_expr(p.polwithcheck, p.polrelid) = 'false'
  `;
    deepEqual({ ...guard }, { runtime: 15, writer: 16 });
    const [owner] = await pool`
    select r.rolname, r.rolcanlogin, r.rolsuper, r.rolbypassrls, r.rolcreaterole, to_jsonb(c.reloptions) as reloptions,
           has_schema_privilege(r.rolname, 'app', 'CREATE') as can_create,
           has_column_privilege(r.rolname, 'app.product_images', 'storage_path', 'SELECT') as can_read_path
    from pg_class c join pg_roles r on r.oid = c.relowner where c.oid = 'app.public_catalog_products'::regclass
  `;
    deepEqual({ ...owner }, {
      rolname: "app_catalog_reader",
      rolcanlogin: false,
      rolsuper: false,
      rolbypassrls: false,
      rolcreaterole: false,
      reloptions: ["security_barrier=true", "security_invoker=false"],
      can_create: false,
      can_read_path: false,
    });
    const [acl] = await pool`
    select exists (select 1 from pg_proc where pronamespace = 'app'::regnamespace) as has_app_routines,
           exists (select 1 from pg_roles where rolname = 'catalog_test_reader') as has_fixture_reader,
           exists (select 1 from unnest(array['anon','authenticated','service_role','app_writer']) as roles(name)
              where has_any_column_privilege(name, 'app.public_catalog_products', 'SELECT')
                 or has_any_column_privilege(name, 'app.categories', 'SELECT')) as other_roles_can_read,
           exists (select 1 from pg_class c where c.relnamespace = 'app'::regnamespace
             and c.relkind in ('r', 'v') and (has_table_privilege(current_user, c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER')
             or has_any_column_privilege(current_user, c.oid, 'INSERT, UPDATE'))) as runtime_can_write
  `;
    deepEqual({ ...acl }, {
      has_app_routines: false,
      has_fixture_reader: false,
      other_roles_can_read: false,
      runtime_can_write: false,
    });
  },
);
