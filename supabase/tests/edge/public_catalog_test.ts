import { deepEqual, equal, match, ok } from "node:assert/strict";
import postgres from "postgres";
import {
  type CatalogRead,
  createCatalogHandlers,
  createRuntimeCatalogHandlers,
} from "../../functions/_shared/catalog.ts";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import type { ProductRow } from "../../functions/_shared/catalog_repository.ts";
import { createRouter } from "../../functions/_shared/router.ts";

const product = (n: number) =>
  `40000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const category = (n: number) => `30000000-0000-4000-8000-00000000000${n}`;
const cursor = await createCatalogCursor(
  crypto.getRandomValues(new Uint8Array(32)),
);
const options = {
  surface: "public",
  allowedOrigins: [],
  maxBodyBytes: 8192,
} as const;
type Router = ReturnType<typeof createRouter>;
const signImage = (storagePath: string) =>
  Promise.resolve(
    `https://fixture.invalid/image/${storagePath.split("/").at(-1)}`,
  );

function request(route: Router, path: string) {
  return route(new Request(`https://fixture.invalid${path}`));
}

async function data(route: Router, path: string) {
  const response = await request(route, path);
  equal(response.status, 200, path);
  equal(response.headers.get("Cache-Control"), "no-store");
  return (await response.json()).data;
}

async function error(
  route: Router,
  path: string,
  status: number,
  code: string,
) {
  const response = await request(route, path);
  equal(response.status, status, path);
  const payload = await response.json();
  deepEqual(Object.keys(payload), ["error"]);
  equal(payload.error.code, code);
  equal(payload.error.request_id, response.headers.get("X-Request-Id"));
  return payload;
}

const sample: ProductRow = {
  id: product(1),
  shop_id: "20000000-0000-4000-8000-000000000001",
  category_id: category(1),
  name: "Basic shirt",
  price_amount: "9223372036854775807",
  in_stock: true,
  sort_value: "fixture-internal-time",
  description: null,
  attributes: { material: "cotton" },
  images: [{
    id: "50000000-0000-4000-8000-000000000001",
    storage_path: "fixture-private-path/01",
    position: 0,
  }],
};

function mockReader(rows: readonly object[]): CatalogRead {
  return (work) =>
    work(<Rows extends readonly object[]>() => Promise.resolve(rows as Rows));
}

Deno.test("catalog unit maps ProductDetail without internal data or unsafe price conversion", async () => {
  const router = createRouter({
    ...options,
    handlers: createCatalogHandlers({
      read: mockReader([sample]),
      cursor,
      signImage,
    }),
  });
  deepEqual(await data(router, `/products/${sample.id}`), {
    id: sample.id,
    shop_id: sample.shop_id,
    category_id: sample.category_id,
    name: sample.name,
    price_amount: sample.price_amount,
    thumbnail_url: "https://fixture.invalid/image/01",
    in_stock: true,
    description: null,
    attributes: sample.attributes,
    images: [{
      id: sample.images[0].id,
      url: "https://fixture.invalid/image/01",
      position: 0,
    }],
  });
});

Deno.test("catalog unit rejects invalid UUID before DB access", async () => {
  const read: CatalogRead = () => {
    throw new Error("DB must not be called");
  };
  const router = createRouter({
    ...options,
    handlers: createCatalogHandlers({ read, cursor, signImage }),
  });
  await error(router, "/products/bad-id", 400, "VALIDATION_ERROR");
});

Deno.test("catalog unit masks signer failures and rejects raw Storage paths", async () => {
  for (
    const signer of [
      (path: string) => Promise.resolve(path),
      (path: string) => Promise.reject(new Error(path)),
    ]
  ) {
    const router = createRouter({
      ...options,
      handlers: createCatalogHandlers({
        read: mockReader([sample]),
        cursor,
        signImage: signer,
      }),
    });
    const failure = await error(
      router,
      `/products/${sample.id}`,
      503,
      "MEDIA_UNAVAILABLE",
    );
    equal(
      JSON.stringify(failure).includes(sample.images[0].storage_path),
      false,
    );
  }
});

const readerEnv = "SMARTSHOP_CATALOG_READER_DB_URL";
const runtimeEnv = "SMARTSHOP_CATALOG_RUNTIME_DB_URL";
const localEnabled =
  Deno.permissions.querySync({ name: "env", variable: readerEnv }).state ===
    "granted";

function localPool(
  role: "catalog_test_reader" | "app_runtime",
  variable: string,
) {
  let url: URL;
  try {
    url = new URL(Deno.env.get(variable) ?? "");
  } catch {
    throw new Error("Missing isolated catalog test database configuration.");
  }
  if (
    url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
    url.pathname !== "/smartshop_catalog_test" || url.username !== role ||
    !url.port || !url.password || url.search || url.hash
  ) {
    throw new Error("Invalid isolated catalog test database target.");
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

function localTest(
  name: string,
  test: (route: Router) => Promise<void>,
  runtime = false,
) {
  Deno.test({
    name: `catalog PostgreSQL ${name}`,
    ignore: !localEnabled,
    async fn() {
      const login = runtime ? "app_runtime" : "catalog_test_reader";
      const pool = localPool(login, runtime ? runtimeEnv : readerEnv);
      try {
        const [role] = await pool`
          select current_user as name, session_user as login, rolsuper, rolbypassrls
          from pg_catalog.pg_roles where rolname = current_user
        `;
        deepEqual({ ...role }, {
          name: login,
          login,
          rolsuper: false,
          rolbypassrls: false,
        });
        if (runtime) {
          await test(
            createRouter({
              ...options,
              handlers: createRuntimeCatalogHandlers({
                pool,
                cursor,
                signImage,
              }),
            }),
          );
        } else {
          const read: CatalogRead = (work) =>
            pool.begin("read only", async (sql) => ({ value: await work(sql) }))
              .then(({ value }) => value);
          await test(
            createRouter({
              ...options,
              handlers: createCatalogHandlers({ read, cursor, signImage }),
            }),
          );
        }
      } finally {
        await pool.end({ timeout: 2 });
      }
    },
  });
}

localTest(
  "categories: active only, deterministic name/ID ordering, final cursor",
  async (route) => {
    const first = await data(route, "/categories?limit=1");
    deepEqual(first.items, [{ id: category(1), name: "A", slug: "a-first" }]);
    const second = await data(
      route,
      `/categories?limit=1&cursor=${first.next_cursor}`,
    );
    deepEqual(second.items.map((item: { id: string }) => item.id), [
      category(3),
    ]);
    const last = await data(
      route,
      `/categories?limit=1&cursor=${second.next_cursor}`,
    );
    deepEqual(last, {
      items: [{ id: category(2), name: "B", slug: "b" }],
      next_cursor: null,
    });
  },
);

localTest(
  "list: excludes draft/hidden/moderated, invalid shop, inactive category and missing image",
  async (route) => {
    const page = await data(route, "/products");
    deepEqual(page.items.map((item: { id: string }) => item.id), [
      product(3),
      product(2),
      product(1),
    ]);
    deepEqual(Object.keys(page.items[0]).sort(), [
      "category_id",
      "id",
      "in_stock",
      "name",
      "price_amount",
      "shop_id",
      "thumbnail_url",
    ]);
    equal(page.next_cursor, null);
    for (const n of [4, 5, 6, 7, 8, 9]) {
      await error(route, `/products/${product(n)}`, 404, "NOT_FOUND");
    }
  },
);

localTest(
  "detail: returns only images for the selected product in position order",
  async (route) => {
    const result = await data(route, `/products/${product(1)}`);
    deepEqual(result, {
      id: product(1),
      shop_id: sample.shop_id,
      category_id: category(1),
      name: "Basic shirt",
      price_amount: "10",
      thumbnail_url: "https://fixture.invalid/image/01",
      in_stock: true,
      description: "Soft cotton",
      attributes: { material: "cotton" },
      images: [
        {
          id: "50000000-0000-4000-8000-000000000001",
          url: "https://fixture.invalid/image/01",
          position: 0,
        },
        {
          id: "50000000-0000-4000-8000-000000000011",
          url: "https://fixture.invalid/image/11",
          position: 1,
        },
      ],
    });
    equal(JSON.stringify(result).includes("fixture-private-path"), false);
  },
);

localTest("detail: an absent product returns 404", async (route) => {
  await error(route, `/products/${product(99)}`, 404, "NOT_FOUND");
});

localTest(
  "filters: keyword, category and inclusive price range",
  async (route) => {
    const result = await data(
      route,
      `/products?q=sHIRT&category_id=${category(1)}&min_price=10&max_price=30`,
    );
    deepEqual(result.items.map((item: { id: string }) => item.id), [
      product(1),
    ]);
    equal((await data(route, "/products?q=cotton")).items[0].id, product(1));
    deepEqual(
      await data(route, `/products?category_id=${category(2)}&max_price=29`),
      { items: [], next_cursor: null },
    );
  },
);

localTest(
  "keyset pagination retains timestamp microseconds and breaks ties by ID",
  async (route) => {
    const first = await data(route, "/products?limit=1");
    const second = await data(
      route,
      `/products?limit=1&cursor=${first.next_cursor}`,
    );
    const third = await data(
      route,
      `/products?limit=1&cursor=${second.next_cursor}`,
    );
    deepEqual(
      [...first.items, ...second.items, ...third.items].map(({ id }) => id),
      [product(3), product(2), product(1)],
    );
    equal(third.next_cursor, null);
  },
);

localTest(
  "cursor rejects tampering, filter changes and cross-route use",
  async (route) => {
    const { next_cursor } = await data(
      route,
      `/products?limit=1&category_id=${category(1)}`,
    );
    ok(next_cursor);
    const tampered = `${next_cursor[0] === "A" ? "B" : "A"}${
      next_cursor.slice(1)
    }`;
    await error(
      route,
      `/products?category_id=${category(1)}&cursor=${tampered}`,
      400,
      "VALIDATION_ERROR",
    );
    await error(
      route,
      `/products?category_id=${category(2)}&cursor=${next_cursor}`,
      400,
      "VALIDATION_ERROR",
    );
    await error(
      route,
      `/categories?cursor=${next_cursor}`,
      400,
      "VALIDATION_ERROR",
    );
    const next = await data(
      route,
      `/products?limit=50&category_id=${category(1)}&cursor=${next_cursor}`,
    );
    equal(next.items[0].id, product(1));
  },
);

localTest(
  "price near bigint max compares exactly and stays a string",
  async (route) => {
    const page = await data(
      route,
      "/products?min_price=9223372036854775806&max_price=9223372036854775807",
    );
    equal(page.items.length, 1);
    equal(page.items[0].price_amount, "9223372036854775807");
    equal(page.items[0].in_stock, false);
    const detail = await data(route, `/products/${product(2)}`);
    equal(detail.price_amount, "9223372036854775807");
  },
);

localTest(
  "search treats quote and wildcard characters as literal data",
  async (route) => {
    const literal = encodeURIComponent("'_%");
    deepEqual(await data(route, `/products?q=${literal}`), {
      items: [],
      next_cursor: null,
    });
    equal((await data(route, "/products")).items.length, 3);
  },
);

localTest(
  "app_runtime remains denied on all three routes and emits safe 503 errors",
  async (route) => {
    for (
      const path of ["/categories", "/products", `/products/${product(1)}`]
    ) {
      const failure = await error(route, path, 503, "SERVICE_UNAVAILABLE");
      match(failure.error.message, /^Dịch vụ/);
      equal(JSON.stringify(failure).includes("42501"), false);
      equal(JSON.stringify(failure).includes("app_runtime"), false);
    }
  },
  true,
);
