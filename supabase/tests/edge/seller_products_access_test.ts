import { deepEqual, equal, ok } from "node:assert/strict";
import postgres from "postgres";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  createPublicGateway,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import {
  createImageTokenSigner,
  createMemoryStorageAdapter,
} from "../../functions/_shared/storage.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";

const dsnName = "SMARTSHOP_SELLER_ACCESS_DB_URL";
const sealedDsnName = "SMARTSHOP_SELLER_SEALED_DB_URL";
const allowedOrigins = ["https://app.smartshop.test"];

const ids = {
  sellerA: authIds.buyerA,
  buyerB: authIds.buyerB,
  sellerB: "10000000-0000-4000-8000-000000000003",
  admin: authIds.admin,
  roleless: "30000000-0000-4000-8000-000000000002",
  shop1: "20000000-0000-4000-8000-000000000001",
  shop3: "20000000-0000-4000-8000-000000000003",
  catActive: "30000000-0000-4000-8000-000000000001",
  catInactive: "30000000-0000-4000-8000-000000000004",
  product1: "40000000-0000-4000-8000-000000000001",
  product6Mod: "40000000-0000-4000-8000-000000000006",
  product10Shop3: "40000000-0000-4000-8000-000000000010",
  product11: "40000000-0000-4000-8000-000000000011",
  order2: "d0000000-0000-4000-8000-000000000002",
};

const JPEG_BYTES = new Uint8Array([
  0xff,
  0xd8,
  0xff,
  0xe0,
  0x00,
  0x10,
  0x4a,
  0x46,
  0x49,
  0x46,
  0x00,
  0x01,
]);
const PNG_BYTES = new Uint8Array([
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
  0x00,
  0x00,
  0x00,
  0x0d,
]);
const SVG_BYTES = new TextEncoder().encode(
  "<svg><script>alert(1)</script></svg>",
);

const cursor = await createCatalogCursor(
  crypto.getRandomValues(new Uint8Array(32)),
);
const quoteSigner = await createQuoteSigner(
  crypto.getRandomValues(new Uint8Array(32)),
);
const imageTokenSigner = await createImageTokenSigner(
  crypto.getRandomValues(new Uint8Array(32)),
);

const sellerA = await signedHeaders({ sub: ids.sellerA });
const buyerB = await signedHeaders({
  sub: ids.buyerB,
  app_metadata: { role: "seller" }, // forged JWT metadata must be ignored
});
const sellerB = await signedHeaders({ sub: ids.sellerB });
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

async function call(
  gw: Gateway,
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  headers: Headers,
  expectedStatus: number,
  body?: unknown,
  extraHeaders?: Record<string, string>,
) {
  const reqHeaders = new Headers(headers);
  if (body !== undefined) reqHeaders.set("Content-Type", "application/json");
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) reqHeaders.set(k, v);
  }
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
  fn: (pool: Pool, other: Pool) => Promise<void>,
) {
  const url = Deno.permissions.querySync({ name: "env", variable: envVar })
      .state === "granted"
    ? Deno.env.get(envVar)
    : undefined;
  Deno.test({
    name,
    ignore: !url,
    async fn() {
      const pool = openPool(url!);
      const other = openPool(url!);
      try {
        await fn(pool, other);
      } finally {
        await Promise.all([
          pool.end({ timeout: 5 }),
          other.end({ timeout: 5 }),
        ]);
      }
    },
  });
}

Deno.test("Seller Products routes reject missing or invalid JWT without touching DB", async () => {
  const untouchedPool = {
    begin() {
      throw new Error("DB must not be touched for unauthenticated requests");
    },
  } as unknown as Pool;
  const storage = createMemoryStorageAdapter();
  const gw = createPrivateGateway({
    pool: untouchedPool,
    authenticate: requireActor,
    cursor,
    quoteSigner,
    storage,
    imageTokenSigner,
    allowedOrigins,
    basePath: "/api-v1-private",
  });

  const unauth = new Headers();
  const badJwt = new Headers({ Authorization: "Bearer not-a-jwt" });
  const cases: Array<["GET" | "POST" | "PATCH", string, unknown?]> = [
    ["GET", "/api-v1-private/seller/products"],
    [
      "POST",
      "/api-v1-private/seller/products",
      { name: "Draft", category_id: ids.catActive, price_amount: "1000" },
    ],
    [
      "POST",
      `/api-v1-private/seller/products/${ids.product1}/image-upload-session`,
      { content_type: "image/jpeg", size_bytes: 128 },
    ],
    [
      "PATCH",
      `/api-v1-private/seller/products/${ids.product1}`,
      { name: "Updated" },
    ],
  ];

  for (const [method, path, body] of cases) {
    const r1 = await call(gw, method, path, unauth, 401, body);
    equal(r1.payload.error.code, "UNAUTHENTICATED");
    const r2 = await call(gw, method, path, badJwt, 401, body);
    equal(r2.payload.error.code, "UNAUTHENTICATED");
  }
});

dbTest(
  sealedDsnName,
  "Seller Products routes fail closed (503) on sealed 13-migration Sprint 8 baseline",
  async (pool) => {
    const storage = createMemoryStorageAdapter();
    const gw = createPrivateGateway({
      pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      storage,
      imageTokenSigner,
      allowedOrigins,
      basePath: "/api-v1-private",
    });

    const r1 = await call(
      gw,
      "GET",
      "/api-v1-private/seller/products",
      sellerA,
      503,
    );
    equal(r1.payload.error.code, "SERVICE_UNAVAILABLE");

    const r2 = await call(
      gw,
      "POST",
      "/api-v1-private/seller/products",
      sellerA,
      503,
      { name: "Blocked", category_id: ids.catActive, price_amount: "1000" },
    );
    equal(r2.payload.error.code, "SERVICE_UNAVAILABLE");

    const r3 = await call(
      gw,
      "POST",
      `/api-v1-private/seller/products/${ids.product1}/image-upload-session`,
      sellerA,
      503,
      { content_type: "image/jpeg", size_bytes: 128 },
    );
    equal(r3.payload.error.code, "SERVICE_UNAVAILABLE");

    const r4 = await call(
      gw,
      "PATCH",
      `/api-v1-private/seller/products/${ids.product1}`,
      sellerA,
      503,
      { name: "Blocked" },
    );
    equal(r4.payload.error.code, "SERVICE_UNAVAILABLE");
  },
);

dbTest(
  dsnName,
  "TC-AUTH-06 & TC-PROD-01: Seller CRUD, Private Storage upload/magic-bytes, activation, public signing & revocation",
  async (pool) => {
    let clockMs = Date.UTC(2026, 11, 11, 12, 0, 0);
    const now = () => clockMs;
    const storage = createMemoryStorageAdapter({ now });
    // Seed existing fixture image paths so listing existing Shop 1/3 products can sign them cleanly.
    const existingImages = [
      "shops/20000000-0000-4000-8000-000000000001/products/40000000-0000-4000-8000-000000000001/1.jpg",
      "shops/20000000-0000-4000-8000-000000000001/products/40000000-0000-4000-8000-000000000001/2.jpg",
      "shops/20000000-0000-4000-8000-000000000001/products/40000000-0000-4000-8000-000000000005/1.jpg",
      "shops/20000000-0000-4000-8000-000000000001/products/40000000-0000-4000-8000-000000000006/1.jpg",
      "shops/20000000-0000-4000-8000-000000000001/products/40000000-0000-4000-8000-000000000011/1.jpg",
      "shops/20000000-0000-4000-8000-000000000003/products/40000000-0000-4000-8000-000000000010/1.jpg",
    ];
    for (const p of existingImages) storage.seedObject(p, JPEG_BYTES);

    const priv = createPrivateGateway({
      pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      storage,
      imageTokenSigner,
      allowedOrigins,
      basePath: "/api-v1-private",
      now,
    });
    const pub = createPublicGateway({
      pool,
      cursor,
      storage,
      allowedOrigins,
      basePath: "/api-v1-public",
    });

    // 1. Non-Sellers denied (Buyer with forged seller metadata, Admin, Roleless).
    for (const actorHeaders of [buyerB, admin, roleless]) {
      const r = await call(
        priv,
        "GET",
        "/api-v1-private/seller/products",
        actorHeaders,
        403,
      );
      equal(r.payload.error.code, "FORBIDDEN");
    }

    // 2. Cross-shop isolation: Seller B only sees Shop 3 and gets 404 on Shop 1 products.
    const sellerBList = await call(
      priv,
      "GET",
      "/api-v1-private/seller/products",
      sellerB,
      200,
    );
    ok(sellerBList.payload.data.items.length >= 1);
    for (const item of sellerBList.payload.data.items) {
      equal(item.shop_id, ids.shop3);
      equal(JSON.stringify(item).includes("storage_path"), false);
    }
    const crossSession = await call(
      priv,
      "POST",
      `/api-v1-private/seller/products/${ids.product1}/image-upload-session`,
      sellerB,
      404,
      { content_type: "image/jpeg", size_bytes: 128 },
    );
    equal(crossSession.payload.error.code, "NOT_FOUND");
    const crossPatch = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${ids.product1}`,
      sellerB,
      404,
      { name: "Hijack" },
    );
    equal(crossPatch.payload.error.code, "NOT_FOUND");

    // 3. Create draft product (stock=0, status='draft') & reject inactive category.
    const badCat = await call(
      priv,
      "POST",
      "/api-v1-private/seller/products",
      sellerA,
      400,
      { name: "Bad Cat", category_id: ids.catInactive, price_amount: "50000" },
    );
    equal(badCat.payload.error.code, "VALIDATION_ERROR");

    const created = await call(
      priv,
      "POST",
      "/api-v1-private/seller/products",
      sellerA,
      201,
      {
        name: "Ao Khoac Sprint 9",
        category_id: ids.catActive,
        price_amount: "199000",
        description: "Cotton 100%",
        attributes: { color: "navy", size: "L" },
      },
    );
    const prod = created.payload.data;
    equal(prod.shop_id, ids.shop1);
    equal(prod.status, "draft");
    equal(prod.stock_quantity, 0);
    equal(prod.moderation_hidden, false);
    equal(prod.price_amount, "199000");
    deepEqual(prod.images, []);

    // Empty PATCH rejected.
    const emptyPatch = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${prod.id}`,
      sellerA,
      400,
      {},
    );
    equal(emptyPatch.payload.error.code, "VALIDATION_ERROR");

    // Activation without images rejected -> 409 PRODUCT_NOT_READY.
    const notReady = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${prod.id}`,
      sellerA,
      409,
      { status: "active" },
    );
    equal(notReady.payload.error.code, "PRODUCT_NOT_READY");

    // 4. Upload session validation (MIME / >5MB -> 422 MEDIA_INVALID).
    const badMime = await call(
      priv,
      "POST",
      `/api-v1-private/seller/products/${prod.id}/image-upload-session`,
      sellerA,
      422,
      { content_type: "image/svg+xml", size_bytes: 100 },
    );
    equal(badMime.payload.error.code, "MEDIA_INVALID");

    const tooLarge = await call(
      priv,
      "POST",
      `/api-v1-private/seller/products/${prod.id}/image-upload-session`,
      sellerA,
      422,
      { content_type: "image/jpeg", size_bytes: 5_000_001 },
    );
    equal(tooLarge.payload.error.code, "MEDIA_INVALID");

    // 5. Issue valid JPEG & PNG upload sessions (no storage_path leaked).
    const s1 = await call(
      priv,
      "POST",
      `/api-v1-private/seller/products/${prod.id}/image-upload-session`,
      sellerA,
      201,
      { content_type: "image/jpeg", size_bytes: 1024 },
    );
    equal(s1.payload.data.transport, "signed_upload");
    ok(s1.payload.data.upload_url.startsWith("https://"));
    equal(Object.hasOwn(s1.payload.data, "storage_path"), false);

    // Attaching before upload completes -> 409 UPLOAD_INCOMPLETE.
    const incomplete = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${prod.id}`,
      sellerA,
      409,
      { images: [{ position: 0, image_token: s1.payload.data.image_token }] },
    );
    equal(incomplete.payload.error.code, "UPLOAD_INCOMPLETE");

    // Spoofed magic bytes (SVG uploaded to JPEG slot) -> 422 MEDIA_INVALID.
    const spoofSession = await call(
      priv,
      "POST",
      `/api-v1-private/seller/products/${prod.id}/image-upload-session`,
      sellerA,
      201,
      { content_type: "image/jpeg", size_bytes: 1024 },
    );
    equal(
      storage.uploadWithGrant(spoofSession.payload.data.upload_token, SVG_BYTES)
        .ok,
      true,
    );
    const spoofAttach = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${prod.id}`,
      sellerA,
      422,
      {
        images: [{
          position: 0,
          image_token: spoofSession.payload.data.image_token,
        }],
      },
    );
    equal(spoofAttach.payload.error.code, "MEDIA_INVALID");

    // Cross-product image_token (issued for product1, attached to prod.id) -> 422 MEDIA_INVALID.
    const otherProdSession = await call(
      priv,
      "POST",
      `/api-v1-private/seller/products/${ids.product1}/image-upload-session`,
      sellerA,
      201,
      { content_type: "image/jpeg", size_bytes: 1024 },
    );
    equal(
      storage.uploadWithGrant(
        otherProdSession.payload.data.upload_token,
        JPEG_BYTES,
      ).ok,
      true,
    );
    const crossTok = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${prod.id}`,
      sellerA,
      422,
      {
        images: [{
          position: 0,
          image_token: otherProdSession.payload.data.image_token,
        }],
      },
    );
    equal(crossTok.payload.error.code, "MEDIA_INVALID");

    // Storage outage fails closed with 503 MEDIA_UNAVAILABLE.
    storage.setUnavailable(true);
    const outage = await call(
      priv,
      "POST",
      `/api-v1-private/seller/products/${prod.id}/image-upload-session`,
      sellerA,
      503,
      { content_type: "image/png", size_bytes: 1024 },
    );
    equal(outage.payload.error.code, "MEDIA_UNAVAILABLE");
    storage.setUnavailable(false);

    // Upload real JPEG to s1 and real PNG to s2, then attach & activate atomically.
    const s2 = await call(
      priv,
      "POST",
      `/api-v1-private/seller/products/${prod.id}/image-upload-session`,
      sellerA,
      201,
      { content_type: "image/png", size_bytes: 1024 },
    );
    equal(
      storage.uploadWithGrant(s1.payload.data.upload_token, JPEG_BYTES).ok,
      true,
    );
    equal(
      storage.uploadWithGrant(s2.payload.data.upload_token, PNG_BYTES).ok,
      true,
    );

    const activated = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${prod.id}`,
      sellerA,
      200,
      {
        status: "active",
        stock_quantity: 8,
        expected_stock_quantity: 0,
        images: [
          { position: 0, image_token: s1.payload.data.image_token },
          { position: 1, image_token: s2.payload.data.image_token },
        ],
      },
    );
    equal(activated.payload.data.status, "active");
    equal(activated.payload.data.stock_quantity, 8);
    equal(activated.payload.data.images.length, 2);
    equal(JSON.stringify(activated.payload).includes("storage_path"), false);
    const [img0, img1] = activated.payload.data.images;
    equal(img0.position, 0);
    equal(img1.position, 1);
    equal(storage.readSignedUrl(img0.url).ok, true);
    equal(storage.readSignedUrl(img1.url).ok, true);

    // Position swap 0 <-> 1 without UNIQUE(product_id, position) conflict.
    const swapped = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${prod.id}`,
      sellerA,
      200,
      {
        images: [
          { position: 0, image_id: img1.id },
          { position: 1, image_id: img0.id },
        ],
      },
    );
    equal(swapped.payload.data.images[0].id, img1.id);
    equal(swapped.payload.data.images[1].id, img0.id);

    // 6. Immediately visible on Public Catalog with signed HTTPS URLs (via resolve_public_product_image_path).
    const pubDetail = await call(
      pub,
      "GET",
      `/api-v1-public/products/${prod.id}`,
      new Headers(),
      200,
    );
    equal(pubDetail.payload.data.id, prod.id);
    equal(pubDetail.payload.data.images.length, 2);
    ok(pubDetail.payload.data.thumbnail_url.startsWith("https://"));
    equal(storage.readSignedUrl(pubDetail.payload.data.thumbnail_url).ok, true);

    const pubShop = await call(
      pub,
      "GET",
      `/api-v1-public/shops/${ids.shop1}`,
      new Headers(),
      200,
    );
    ok(
      pubShop.payload.data.products.items.some((p: { id: string }) =>
        p.id === prod.id
      ),
    );

    // 7. Hiding product immediately removes it from Public Catalog & stops public image signing.
    const hidden = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${prod.id}`,
      sellerA,
      200,
      { status: "hidden" },
    );
    equal(hidden.payload.data.status, "hidden");
    const pubHidden = await call(
      pub,
      "GET",
      `/api-v1-public/products/${prod.id}`,
      new Headers(),
      404,
    );
    equal(pubHidden.payload.error.code, "NOT_FOUND");

    // 8. Expired image_token returns 410 UPLOAD_EXPIRED.
    const expSession = await call(
      priv,
      "POST",
      `/api-v1-private/seller/products/${prod.id}/image-upload-session`,
      sellerA,
      201,
      { content_type: "image/jpeg", size_bytes: 512 },
    );
    clockMs += 31 * 60 * 1000;
    const expiredAttach = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${prod.id}`,
      sellerA,
      410,
      {
        images: [{
          position: 2,
          image_token: expSession.payload.data.image_token,
        }],
      },
    );
    equal(expiredAttach.payload.error.code, "UPLOAD_EXPIRED");

    // 9. Moderated product preserves moderation_hidden: true after Seller PATCH and stays hidden publicly.
    const modEdit = await call(
      priv,
      "PATCH",
      `/api-v1-private/seller/products/${ids.product6Mod}`,
      sellerA,
      200,
      { name: "Moderated Renamed", status: "active" },
    );
    equal(modEdit.payload.data.moderation_hidden, true);
    const pubMod = await call(
      pub,
      "GET",
      `/api-v1-public/products/${ids.product6Mod}`,
      new Headers(),
      404,
    );
    equal(pubMod.payload.error.code, "NOT_FOUND");

    // 10. Keyset pagination & cursor scope mismatch check.
    const page1 = await call(
      priv,
      "GET",
      "/api-v1-private/seller/products?limit=2",
      sellerA,
      200,
    );
    equal(page1.payload.data.items.length, 2);
    ok(typeof page1.payload.data.next_cursor === "string");
    const page2 = await call(
      priv,
      "GET",
      `/api-v1-private/seller/products?limit=2&cursor=${
        encodeURIComponent(page1.payload.data.next_cursor)
      }`,
      sellerA,
      200,
    );
    ok(page2.payload.data.items.length >= 1);
    const p1Ids = new Set(
      page1.payload.data.items.map((x: { id: string }) => x.id),
    );
    for (const item of page2.payload.data.items) {
      equal(p1Ids.has(item.id), false);
    }
    const wrongScope = await call(
      priv,
      "GET",
      `/api-v1-private/seller/products?status=draft&cursor=${
        encodeURIComponent(page1.payload.data.next_cursor)
      }`,
      sellerA,
      400,
    );
    equal(wrongScope.payload.error.code, "VALIDATION_ERROR");
  },
);

dbTest(
  dsnName,
  "DB-CONC-02 & DB-CONC-05: 2-connection optimistic stock race vs checkout and pending-order restock ceiling",
  async (pool, other) => {
    const storage = createMemoryStorageAdapter();
    const privSeller = createPrivateGateway({
      pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      storage,
      imageTokenSigner,
      allowedOrigins,
      basePath: "/api-v1-private",
    });
    const privBuyer = createPrivateGateway({
      pool: other,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      storage,
      imageTokenSigner,
      allowedOrigins,
      basePath: "/api-v1-private",
    });

    // --- DB-CONC-02: Buyer B checks out product11 (qty 2, stock 5 -> 3) on connection 2,
    // while Seller A tries to PATCH with stale expected_stock_quantity: 5 on connection 1.
    const addr = await call(
      privBuyer,
      "POST",
      "/api-v1-private/addresses",
      buyerB,
      201,
      {
        recipient_name: "Buyer B Concurrency",
        recipient_phone: "+84901234567",
        address_text: "99 Nguyen Trai, Q1, TP HCM",
      },
    );
    const cartPut = await call(
      privBuyer,
      "PUT",
      "/api-v1-private/cart",
      buyerB,
      200,
      { product_id: ids.product11, quantity: 2 },
    );
    const cartItem = cartPut.payload.data.items.find(
      (item: { product_id: string }) => item.product_id === ids.product11,
    );
    ok(cartItem, "Buyer B cart item for product11 must exist");

    const quoteRes = await call(
      privBuyer,
      "POST",
      "/api-v1-private/checkout/quote",
      buyerB,
      200,
      {
        cart_item_ids: [cartItem.id],
        address_id: addr.payload.data.id,
        payment_method: "demo_cod",
      },
    );
    await call(
      privBuyer,
      "POST",
      "/api-v1-private/checkout",
      buyerB,
      200,
      {
        cart_item_ids: [cartItem.id],
        address_id: addr.payload.data.id,
        payment_method: "demo_cod",
        quote_token: quoteRes.payload.data.quote_token,
      },
      { "Idempotency-Key": crypto.randomUUID() },
    );

    // Seller A still thinks stock is 5 -> must fail 409 STOCK_CHANGED without overwriting buyer's decrement!
    const stalePatch = await call(
      privSeller,
      "PATCH",
      `/api-v1-private/seller/products/${ids.product11}`,
      sellerA,
      409,
      { stock_quantity: 10, expected_stock_quantity: 5 },
    );
    equal(stalePatch.payload.error.code, "STOCK_CHANGED");

    // Retrying with fresh expected_stock_quantity: 3 succeeds cleanly.
    const freshPatch = await call(
      privSeller,
      "PATCH",
      `/api-v1-private/seller/products/${ids.product11}`,
      sellerA,
      200,
      { stock_quantity: 10, expected_stock_quantity: 3 },
    );
    equal(freshPatch.payload.data.stock_quantity, 10);

    // --- DB-CONC-05: On product1 (stock 2, Order 2 pending qty 1), Seller cannot exceed INT4_MAX - pending_qty.
    const overCeiling = await call(
      privSeller,
      "PATCH",
      `/api-v1-private/seller/products/${ids.product1}`,
      sellerA,
      409,
      { stock_quantity: 2147483647, expected_stock_quantity: 2 },
    );
    equal(overCeiling.payload.error.code, "STOCK_LIMIT_EXCEEDED");

    const exactCeiling = await call(
      privSeller,
      "PATCH",
      `/api-v1-private/seller/products/${ids.product1}`,
      sellerA,
      200,
      { stock_quantity: 2147483646, expected_stock_quantity: 2 },
    );
    equal(exactCeiling.payload.data.stock_quantity, 2147483646);

    // Buyer B cancels pending Order 2 on connection 2 -> restocks +1 to exact 2147483647 without overflow!
    const cancelled = await call(
      privBuyer,
      "PATCH",
      `/api-v1-private/orders/${ids.order2}/cancel`,
      buyerB,
      200,
    );
    equal(cancelled.payload.data.status, "cancelled");

    // Verify Seller sees exact stock_quantity = 2147483647 via optimistic patch back to 10.
    const afterCancel = await call(
      privSeller,
      "PATCH",
      `/api-v1-private/seller/products/${ids.product1}`,
      sellerA,
      200,
      { stock_quantity: 10, expected_stock_quantity: 2147483647 },
    );
    equal(afterCancel.payload.data.stock_quantity, 10);
  },
);
