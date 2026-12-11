import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import {
  buildProductImagePath,
  createImageTokenSigner,
  createMemoryStorageAdapter,
  detectImageMimeFromBytes,
  isAllowedImageMime,
  MAX_IMAGE_BYTES,
  StorageUnavailableError,
} from "../../functions/_shared/storage.ts";

// T020 offline security test suite for object-scoped Private Storage (BF-AC-06, BF-SR-05).
const jpegBytes = new Uint8Array([
  0xff,
  0xd8,
  0xff,
  0xe0,
  0x00,
  0x10,
  0x4a,
  0x46,
]);
const pngBytes = new Uint8Array([
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
]);
const fakeSvgBytes = new TextEncoder().encode(
  "<svg><script>alert(1)</script></svg>",
);

const shopA = "20000000-0000-4000-8000-000000000001";
const shopB = "20000000-0000-4000-8000-000000000003";
const prod1 = "40000000-0000-4000-8000-000000000001";
const prod2 = "40000000-0000-4000-8000-000000000002";

Deno.test("T020 Storage MIME & magic bytes: accepts real JPEG/PNG and rejects spoofed or disallowed files", () => {
  equal(isAllowedImageMime("image/jpeg"), true);
  equal(isAllowedImageMime("image/png"), true);
  equal(isAllowedImageMime("image/svg+xml"), false);
  equal(isAllowedImageMime("application/pdf"), false);

  equal(detectImageMimeFromBytes(jpegBytes), "image/jpeg");
  equal(detectImageMimeFromBytes(pngBytes), "image/png");
  equal(detectImageMimeFromBytes(fakeSvgBytes), null);
  equal(detectImageMimeFromBytes(new Uint8Array([0x00, 0x01])), null);
});

Deno.test("T020 Storage image_token: binds (shop_id, product_id, storage_path), detects tamper, cross-scope & expiry", async () => {
  let clock = Date.UTC(2026, 5, 1, 10, 0, 0);
  const signer = await createImageTokenSigner(
    crypto.getRandomValues(new Uint8Array(32)),
    1800,
  );
  const path = buildProductImagePath(shopA, prod1, "image/jpeg");
  ok(path.startsWith(`shops/${shopA}/products/${prod1}/`));
  ok(path.endsWith(".jpg"));

  const { imageToken } = await signer.issue({
    shop_id: shopA,
    product_id: prod1,
    storage_path: path,
    content_type: "image/jpeg",
    max_size_bytes: MAX_IMAGE_BYTES,
  }, clock);

  // Valid for exact (shopA, prod1).
  const okRes = await signer.verify(imageToken, {
    shopId: shopA,
    productId: prod1,
  }, clock);
  equal(okRes.status, "valid");
  if (okRes.status === "valid") {
    equal(okRes.payload.storage_path, path);
  }

  // Rejected for cross-product (shopA, prod2) and cross-shop (shopB, prod1).
  equal(
    (await signer.verify(
      imageToken,
      { shopId: shopA, productId: prod2 },
      clock,
    )).status,
    "invalid",
  );
  equal(
    (await signer.verify(
      imageToken,
      { shopId: shopB, productId: prod1 },
      clock,
    )).status,
    "invalid",
  );

  // Tampered token rejected.
  equal(
    (await signer.verify(
      `${imageToken}x`,
      { shopId: shopA, productId: prod1 },
      clock,
    )).status,
    "invalid",
  );

  // Expired after 30 minutes (1800s).
  clock += 1800 * 1000;
  equal(
    (await signer.verify(
      imageToken,
      { shopId: shopA, productId: prod1 },
      clock,
    )).status,
    "expired",
  );
});

Deno.test("T020 Storage object-scoped upload & download: no-overwrite, expiry, missing object & outage mapping", async () => {
  let clock = Date.UTC(2026, 5, 1, 10, 0, 0);
  const storage = createMemoryStorageAdapter({ now: () => clock });
  const path = buildProductImagePath(shopA, prod1, "image/png");

  // Unuploaded object reports exists: false.
  deepEqual(await storage.inspectObject(path), { exists: false });

  // Issue upload grant -> upload once succeeds -> overwrite attempt rejected (conflict)!
  const grant = await storage.createSignedUpload(path, 1800);
  equal(grant.transport, "signed_upload");
  ok(grant.upload_url.startsWith("https://"));

  deepEqual(storage.uploadWithGrant(grant.upload_token, pngBytes), {
    ok: true,
  });
  deepEqual(storage.uploadWithGrant(grant.upload_token, jpegBytes), {
    ok: false,
    reason: "conflict",
  });

  // Inspect returns real bytes & size.
  const inspected = await storage.inspectObject(path);
  equal(inspected.exists, true);
  if (inspected.exists) {
    equal(inspected.sizeBytes, pngBytes.byteLength);
    equal(detectImageMimeFromBytes(inspected.headBytes), "image/png");
  }

  // Expired upload grant rejected before upload.
  const expiredGrant = await storage.createSignedUpload(
    buildProductImagePath(shopA, prod1, "image/jpeg"),
    60,
  );
  clock += 61 * 1000;
  deepEqual(storage.uploadWithGrant(expiredGrant.upload_token, jpegBytes), {
    ok: false,
    reason: "expired",
  });

  // Signed download URL works for 5 minutes (300s) then expires cleanly.
  const dl = await storage.createSignedDownload(path, 300);
  const readOk = storage.readSignedUrl(dl.url);
  equal(readOk.ok, true);
  clock += 301 * 1000;
  deepEqual(storage.readSignedUrl(dl.url), { ok: false, reason: "expired" });

  // Storage outage throws StorageUnavailableError.
  storage.setUnavailable(true);
  await rejects(
    () => storage.createSignedUpload(path),
    StorageUnavailableError,
  );
  await rejects(() => storage.inspectObject(path), StorageUnavailableError);
  await rejects(
    () => storage.createSignedDownload(path),
    StorageUnavailableError,
  );
});
