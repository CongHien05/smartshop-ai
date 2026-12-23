import { deepEqual, equal, match, ok, throws } from "node:assert/strict";
import { type Actor, guestActor } from "../../functions/_shared/auth.ts";
import {
  ApiError,
  errorResponse,
  responseHeaders,
} from "../../functions/_shared/http.ts";
import {
  apiV1Routes,
  createRouter,
  type HandlerInput,
  type RouteKey,
} from "../../functions/_shared/router.ts";
import fixture from "../fixtures/api-v1.json" with { type: "json" };
import { ids, requireActor, signedHeaders } from "../fixtures/sprint1_auth.ts";

const origin = "https://shop.fixture.invalid";
const config = { allowedOrigins: [origin], maxBodyBytes: 8192 };
const id = fixture.id;
const requestIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const signed = await signedHeaders({
  sub: ids.buyerA,
  app_metadata: { roles: ["admin"] },
});

function request(
  method: string,
  path: string,
  options: {
    authenticated?: boolean;
    headers?: HeadersInit;
    body?: unknown;
    raw?: BodyInit;
  } = {},
): Request {
  const headers = new Headers(options.headers);
  if (options.authenticated) {
    headers.set("Authorization", signed.get("Authorization")!);
  }
  if (options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return new Request(`https://api.fixture.invalid${path}`, {
    method,
    headers,
    body: options.raw ??
      (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });
}

function checkHeaders(response: Response): string {
  const requestId = response.headers.get("X-Request-Id") ?? "";
  match(requestId, requestIdPattern);
  equal(response.headers.get("Cache-Control"), "no-store");
  return requestId;
}

async function checkError(
  response: Response,
  status: number,
  code: string,
): Promise<string> {
  equal(response.status, status);
  const requestId = checkHeaders(response);
  match(response.headers.get("Content-Type") ?? "", /^application\/json\b/);
  const body = await response.json();
  deepEqual(Object.keys(body), ["error"]);
  deepEqual(Object.keys(body.error).sort(), ["code", "message", "request_id"]);
  equal(body.error.code, code);
  equal(body.error.request_id, requestId);
  match(body.error.message, /[À-ỹ]/);
  return requestId;
}

const publicRouter = createRouter({ ...config, surface: "public" });
const privateRouter = createRouter({
  ...config,
  surface: "private",
  authenticate: requireActor,
});

Deno.test("T017 v1.0 matrix matches all 57 unique method/path pairs and exact access groups", () => {
  const expected = fixture.routes.map(({ method, path, access, status }) => ({
    method,
    path,
    access,
    status,
  }));
  const actual = apiV1Routes.map(({ method, path, access, status }) => ({
    method,
    path,
    access,
    status,
  }));
  equal(fixture.version, "1.0");
  equal(actual.length, 57);
  equal(actual.filter(({ access }) => access === "PUB").length, 8);
  equal(actual.filter(({ access }) => access !== "PUB").length, 49);
  equal(new Set(apiV1Routes.map(({ key }) => key)).size, 57);
  deepEqual(actual, expected);
});

for (const entry of fixture.routes) {
  const { method, path, access, status, sample } = entry;
  Deno.test(`T017 mock ${method} ${path} returns ${status} with its contract envelope`, async () => {
    const expected = sample
      ? fixture.samples[sample as keyof typeof fixture.samples]
      : undefined;
    if (status !== 204) ok(expected);
    const input = entry.request;
    let handlerRequestId: string | undefined;
    let calls = 0;
    let allowedAccess: string | undefined;
    const key = `${method} ${path}` as RouteKey;
    const handlers: NonNullable<
      Parameters<typeof createRouter>[0]["handlers"]
    > = {
      [key]: (context: HandlerInput) => {
        calls++;
        handlerRequestId = context.requestId;
        equal(context.actor.id, access === "PUB" ? "" : ids.buyerA);
        equal(context.actor.kind, access === "PUB" ? "guest" : "authenticated");
        equal(context.id, path.includes("{id}") ? id : undefined);
        deepEqual(context.body, input?.body);
        equal(context.idempotencyKey, input?.idempotencyKey);
        for (const [name, value] of new URLSearchParams(input?.query)) {
          equal(context.query[name], name === "limit" ? Number(value) : value);
        }
        if (status !== 204) return { data: expected };
      },
    };
    const router = access === "PUB"
      ? createRouter({ ...config, surface: "public", handlers })
      : createRouter({
        ...config,
        surface: "private",
        handlers,
        authenticate: requireActor,
        authorize: (actor, role) => {
          equal(actor.id, ids.buyerA);
          allowedAccess = role;
          return Promise.resolve(true);
        },
      });
    const headers = new Headers({
      "X-Request-Id": "untrusted",
      "X-Role": "admin",
    });
    if (input?.idempotencyKey) {
      headers.set("Idempotency-Key", input.idempotencyKey);
    }
    const resource = path.replace("{id}", id) +
      (input?.query ? `?${input.query}` : "");
    // On public routes a valid bearer must still produce the Guest actor.
    const response = await router(
      request(method, resource, {
        authenticated: true,
        headers,
        body: input?.body,
      }),
    );
    equal(response.status, status);
    equal(calls, 1);
    equal(checkHeaders(response), handlerRequestId);
    equal(
      allowedAccess,
      access === "PUB" || access === "U" ? undefined : access,
    );
    if (status === 204) {
      equal(response.body, null);
      equal(response.headers.get("Content-Type"), null);
    } else {
      match(response.headers.get("Content-Type") ?? "", /^application\/json\b/);
      deepEqual(await response.json(), { data: expected });
    }
  });
}

Deno.test("T017 fixture projections check schema and sensitive-field boundaries", () => {
  const { samples } = fixture;
  deepEqual(Object.keys(samples.Profile).sort(), [
    "display_name",
    "id",
    "roles",
  ]);
  deepEqual(Object.keys(samples.ProductDetail).sort(), [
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
  match(samples.ProductDetail.price_amount, /^\d+$/);
  equal(typeof samples.ProductDetail.in_stock, "boolean");
  deepEqual(Object.keys(samples.ProductDetail.images[0]).sort(), [
    "id",
    "position",
    "url",
  ]);
  deepEqual(Object.keys(samples.Cart.items[0]).sort(), [
    "availability",
    "id",
    "product",
    "product_id",
    "quantity",
    "shop_id",
  ]);
  equal(typeof samples.Cart.items[0].quantity, "number");
  deepEqual(Object.keys(samples.Quote).sort(), [
    "currency",
    "expires_at",
    "items",
    "quote_token",
    "shop_id",
    "total_amount",
  ]);
  deepEqual(Object.keys(samples.Quote.items[0]).sort(), [
    "cart_item_id",
    "product_name",
    "quantity",
    "unit_price",
  ]);
  deepEqual(Object.keys(samples.BuyerOrder.shipping).sort(), [
    "address_text",
    "recipient_name",
    "recipient_phone",
  ]);
  deepEqual(Object.keys(samples.OrderPage.items[0]).sort(), [
    "created_at",
    "currency",
    "id",
    "payment_method",
    "shop_id",
    "status",
    "total_amount",
  ]);
  equal(Object.hasOwn(samples.SellerOrder, "shipping"), false);
  deepEqual(Object.keys(samples.AdminUserPage.items[0]).sort(), [
    "created_at",
    "display_name",
    "id",
    "roles",
  ]);
  deepEqual(samples.EmptyPage, { items: [], next_cursor: null });
  equal(typeof samples.ProductPage.next_cursor, "string");
  deepEqual(Object.keys(samples.AiAnswer.products[0]).sort(), [
    "currency",
    "id",
    "in_stock",
    "name",
    "price_amount",
    "product_path",
    "thumbnail_url",
  ]);
});

Deno.test("T017 all 49 private routes require a verified JWT", async () => {
  let checked = 0;
  for (const entry of fixture.routes.filter(({ access }) => access !== "PUB")) {
    const path = entry.path.replace("{id}", id);
    const response = await privateRouter(
      request(entry.method, path, { body: entry.request?.body }),
    );
    await checkError(response, 401, "UNAUTHENTICATED");
    checked++;
  }
  equal(checked, 49);
  const forged = await signedHeaders({}, true);
  await checkError(
    await privateRouter(request("GET", "/me", { headers: forged })),
    401,
    "UNAUTHENTICATED",
  );
});

Deno.test("T018 actor returned by auth is checked and supplied roles do not bypass authorization", async () => {
  let handled = false;
  const handlers = {
    "GET /admin/users": () => {
      handled = true;
      return { data: fixture.samples.AdminUserPage };
    },
  };
  for (
    const actor of [
      guestActor,
      { kind: "authenticated", id: ids.buyerB } as Actor,
    ]
  ) {
    const router = createRouter({
      ...config,
      surface: "private",
      handlers,
      authenticate: () => Promise.resolve(actor),
    });
    await checkError(
      await router(request("GET", "/admin/users", { authenticated: true })),
      401,
      "UNAUTHENTICATED",
    );
  }
  const router = createRouter({
    ...config,
    surface: "private",
    handlers,
    authenticate: requireActor,
  });
  const req = request("GET", "/admin/users", {
    authenticated: true,
    headers: { "X-Role": "admin" },
  });
  await checkError(await router(req), 403, "FORBIDDEN");
  equal(handled, false);
});

Deno.test("T018 no handler returns 503 without authorizing against a business data source", async () => {
  let roleLookups = 0;
  const privateWithoutHandler = createRouter({
    ...config,
    surface: "private",
    authenticate: requireActor,
    authorize: () => {
      roleLookups++;
      return Promise.resolve(true);
    },
  });
  await checkError(
    await privateWithoutHandler(
      request("GET", "/cart", { authenticated: true }),
    ),
    503,
    "SERVICE_UNAVAILABLE",
  );
  await checkError(
    await publicRouter(request("GET", "/products")),
    503,
    "SERVICE_UNAVAILABLE",
  );
  equal(roleLookups, 0);
});

Deno.test("T018 rejects wrong methods, unknown routes and the wrong routing surface", async () => {
  for (
    const [router, method, path] of [
      [publicRouter, "POST", "/products"],
      [publicRouter, "HEAD", "/products"],
      [publicRouter, "OPTIONS", "/products"],
      [publicRouter, "GET", "/me"],
      [privateRouter, "GET", "/products"],
      [publicRouter, "GET", "/products/"],
      [privateRouter, "GET", "/health"],
      [privateRouter, "DELETE", "/cart"],
    ] as const
  ) {
    await checkError(
      await router(request(method, path, { authenticated: true })),
      404,
      "NOT_FOUND",
    );
  }
});

Deno.test("T018 configured mount strips its exact prefix once", async () => {
  const basePath = "/functions/v1/api-v1-public";
  const router = createRouter({
    ...config,
    surface: "public",
    basePath,
    handlers: {
      "GET /products/{id}": (input) => {
        equal(input.id, id);
        return { data: fixture.samples.ProductDetail };
      },
    },
  });
  equal(
    (await router(request("GET", `${basePath}/products/${id}`))).status,
    200,
  );
  for (
    const path of [
      `/products/${id}`,
      `${basePath}-extra/products/${id}`,
      `${basePath}${basePath}/products/${id}`,
    ]
  ) {
    await checkError(await router(request("GET", path)), 404, "NOT_FOUND");
  }
});

const checkout = {
  cart_item_ids: [id],
  address_id: id,
  payment_method: "demo_cod",
  quote_token: "fixture-placeholder",
};
const validationCases: [string, string, string, unknown, number?, string?][] = [
  ["invalid UUID path", "GET", "/products/invalid", undefined],
  ["invalid percent escape", "GET", "/products/%not-encoded", undefined],
  ["unknown query field", "GET", "/products?role=admin", undefined],
  ["duplicate query field", "GET", "/products?limit=1&limit=2", undefined],
  ["pagination too large", "GET", "/products?limit=51", undefined],
  ["pagination is positive", "GET", "/products?limit=0", undefined],
  ["pagination must be integer", "GET", "/products?limit=1.5", undefined],
  ["cursor cannot be blank", "GET", "/products?cursor=", undefined],
  ["detail rejects pagination", "GET", `/products/${id}?limit=5`, undefined],
  [
    "inverted price range",
    "GET",
    "/products?min_price=3&max_price=2",
    undefined,
  ],
  [
    "price above int64",
    "GET",
    "/products?max_price=9223372036854775808",
    undefined,
  ],
  ["missing field", "PATCH", "/me", {}],
  ["client role field", "PATCH", "/me", {
    display_name: "Mẫu",
    roles: ["admin"],
  }],
  ["camelCase field", "PATCH", "/me", { displayName: "Mẫu" }],
  ["root array payload", "PATCH", "/me", [{ display_name: "Mẫu" }]],
  ["extra body on bodyless route", "POST", "/seller-applications", {
    user_id: id,
  }],
  [
    "invalid product status",
    "GET",
    "/seller/products?status=deleted",
    undefined,
  ],
  ["numeric VND value", "POST", "/seller/products", {
    name: "Mẫu",
    category_id: id,
    price_amount: 100,
  }],
  ["unknown nested field", "PATCH", `/seller/products/${id}`, {
    images: [{ image_id: id, position: 0, role: "admin" }],
  }],
  ["image id/token are exclusive", "PATCH", `/seller/products/${id}`, {
    images: [{ image_id: id, image_token: "fixture", position: 0 }],
  }],
  ["stock and expected stock are paired", "PATCH", `/seller/products/${id}`, {
    stock_quantity: 4,
  }],
  ["cart quantity exceeds int32", "PUT", "/cart", {
    product_id: id,
    quantity: 2147483648,
  }],
  ["bad phone type", "POST", "/addresses", {
    recipient_name: "Mẫu",
    recipient_phone: 900,
    address_text: "Mẫu",
  }],
  ["wrong array element type", "POST", "/checkout/quote", {
    cart_item_ids: [5],
    address_id: id,
    payment_method: "demo_cod",
  }],
  [
    "duplicate cart items",
    "POST",
    "/checkout/quote",
    { cart_item_ids: [id, id], address_id: id, payment_method: "demo_cod" },
    422,
    "CART_SELECTION_INVALID",
  ],
  [
    "checkout requires an idempotency key",
    "POST",
    "/checkout",
    checkout,
    400,
    "IDEMPOTENCY_KEY_INVALID",
  ],
  ["moderation only hides", "PATCH", `/admin/content/${id}/visibility`, {
    resource_type: "video",
    visible: true,
  }],
];

for (
  const [label, method, path, body, status = 400, code = "VALIDATION_ERROR"]
    of validationCases
) {
  Deno.test(`T018 validation rejects ${label}`, async () => {
    const router = path.startsWith("/products") ? publicRouter : privateRouter;
    await checkError(
      await router(request(method, path, { authenticated: true, body })),
      status,
      code,
    );
  });
}

Deno.test("T018 supports default pagination, opaque cursor, and empty pages", async () => {
  const router = createRouter({
    ...config,
    surface: "public",
    handlers: {
      "GET /categories": ({ query }) => {
        equal(query.limit, 20);
        equal(query.cursor, "opaque/next=page");
        return { data: fixture.samples.EmptyPage };
      },
    },
  });
  const response = await router(
    request("GET", "/categories?cursor=opaque%2Fnext%3Dpage"),
  );
  equal(response.status, 200);
  deepEqual(await response.json(), { data: { items: [], next_cursor: null } });
});

Deno.test("T018 rejects malformed JSON, content type and prototype field", async () => {
  for (
    const options of [
      { raw: "{", headers: { "Content-Type": "application/json" } },
      {
        body: { display_name: "Mẫu" },
        headers: { "Content-Type": "text/plain" },
      },
      {
        raw: '{"display_name":"Mẫu","__proto__":{}}',
        headers: { "Content-Type": "application/json" },
      },
    ]
  ) {
    await checkError(
      await privateRouter(
        request("PATCH", "/me", { authenticated: true, ...options }),
      ),
      400,
      "VALIDATION_ERROR",
    );
  }
});

Deno.test("T018 bounds actual body bytes even when Content-Length is smaller", async () => {
  const router = createRouter({
    ...config,
    maxBodyBytes: 24,
    surface: "private",
    authenticate: requireActor,
  });
  const body = { display_name: "ấấấấấấấấấấ" };
  for (const length of ["500", "1"]) {
    const req = request("PATCH", "/me", {
      authenticated: true,
      body,
      headers: { "Content-Length": length },
    });
    await checkError(await router(req), 413, "PAYLOAD_TOO_LARGE");
  }
});

Deno.test("T018 sends CORS only for allowed origins and approved preflight methods", async () => {
  const headers = {
    Origin: origin,
    "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers":
      "Authorization, Idempotency-Key, Content-Type",
  };
  const response = await privateRouter(
    request("OPTIONS", "/checkout", { headers }),
  );
  equal(response.status, 204);
  equal(response.body, null);
  checkHeaders(response);
  equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  equal(response.headers.get("Access-Control-Allow-Methods"), "POST");
  match(
    response.headers.get("Access-Control-Allow-Headers") ?? "",
    /idempotency-key/,
  );
  match(
    response.headers.get("Access-Control-Expose-Headers") ?? "",
    /X-Request-Id, Retry-After/,
  );
  match(
    response.headers.get("Vary") ?? "",
    /Origin.*Access-Control-Request-Method.*Access-Control-Request-Headers/,
  );
  const blocked = await privateRouter(
    request("OPTIONS", "/checkout", {
      headers: { ...headers, Origin: "https://other.fixture.invalid" },
    }),
  );
  await checkError(blocked, 403, "FORBIDDEN");
  equal(blocked.headers.get("Access-Control-Allow-Origin"), null);
  await checkError(
    await privateRouter(
      request("OPTIONS", "/checkout", {
        headers: { ...headers, "Access-Control-Request-Method": "DELETE" },
      }),
    ),
    404,
    "NOT_FOUND",
  );
  await checkError(
    await privateRouter(
      request("OPTIONS", "/checkout", {
        headers: { ...headers, "Access-Control-Request-Headers": "x-role" },
      }),
    ),
    403,
    "FORBIDDEN",
  );
  throws(
    () => createRouter({ ...config, surface: "public", allowedOrigins: ["*"] }),
    /Invalid API CORS origin/,
  );
});

Deno.test("T018 normalizes processing and rate limits with Retry-After", async () => {
  const router = createRouter({
    ...config,
    surface: "private",
    authenticate: requireActor,
    authorize: () => Promise.resolve(true),
    handlers: {
      "POST /checkout": () => ({ processing: true, retryAfter: 2 }),
      "POST /ai/chat": () => {
        throw new ApiError("RATE_LIMITED", 10);
      },
    },
  });
  const pending = await router(
    request("POST", "/checkout", {
      authenticated: true,
      body: checkout,
      headers: { "Idempotency-Key": id },
    }),
  );
  equal(pending.status, 202);
  checkHeaders(pending);
  equal(pending.headers.get("Retry-After"), "2");
  deepEqual(await pending.json(), { data: fixture.samples.Processing });
  const limited = await router(
    request("POST", "/ai/chat", {
      authenticated: true,
      body: { question: "Mẫu?" },
    }),
  );
  await checkError(limited, 429, "RATE_LIMITED");
  equal(limited.headers.get("Retry-After"), "10");
});

Deno.test("T018 normalizes resource 404 and sanitizes an unexpected failure", async () => {
  const router = createRouter({
    ...config,
    surface: "public",
    handlers: {
      "GET /products/{id}": () => {
        throw new ApiError("NOT_FOUND");
      },
      "GET /products": () => {
        throw new Error("fixture-internal-sensitive-detail");
      },
    },
  });
  const first = await checkError(
    await router(request("GET", `/products/${id}`)),
    404,
    "NOT_FOUND",
  );
  const second = await checkError(
    await router(request("GET", `/products/${id}`)),
    404,
    "NOT_FOUND",
  );
  ok(first !== second);
  const failed = await router(request("GET", "/products"));
  equal(
    (await failed.clone().text()).includes("fixture-internal-sensitive-detail"),
    false,
  );
  await checkError(failed, 500, "INTERNAL_ERROR");
});

for (const example of fixture.gatewayCases) {
  Deno.test(`T017 simulated adapter ${example.kind} ${example.method} ${example.path}`, async () => {
    let upstreamCalls = 0;
    const mockUpstream = () => {
      upstreamCalls++;
      return example.kind === "gateway"
        ? Promise.resolve(new Response("raw gateway response", { status: 401 }))
        : Promise.reject(new TypeError("simulated network error"));
    };
    // A owns the adapter. This mock checks the expected wire format for its handoff.
    const normalized = await mockUpstream().then(
      (upstream) =>
        upstream.status === 401
          ? errorResponse(responseHeaders(), new ApiError("UNAUTHENTICATED"))
          : upstream,
      () =>
        errorResponse(
          responseHeaders(),
          new ApiError(
            example.method === "POST" && example.path === "/checkout"
              ? "CHECKOUT_OUTCOME_UNKNOWN"
              : "SERVICE_UNAVAILABLE",
          ),
        ),
    );
    await checkError(normalized, example.status, example.code);
    equal(upstreamCalls, 1);
  });
}
