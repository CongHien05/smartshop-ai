import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  createPublicGateway,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import { DEFAULT_MEDIA_BUCKET } from "../../functions/_shared/storage.ts";
import { createMemoryQuotaStore } from "../../functions/_shared/video_quota.ts";
import {
  createSupabaseVideoStorageAdapter,
  verifyMp4Video,
} from "../../functions/_shared/video_storage.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";
import { createMockVideoDb } from "./_video_test_helpers.ts";

const fastStartBytes = await Deno.readFile(
  new URL("../fixtures/real_h264_aac_faststart.mp4", import.meta.url),
);
const tailMoovBytes = await Deno.readFile(
  new URL("../fixtures/real_h264_aac_tailmoov.mp4", import.meta.url),
);

function b64EncodeUtf8(value: string): string {
  return btoa(value);
}

function parseTusMetadata(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const entry of header.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const [key, valB64] = trimmed.split(/\s+/, 2);
    if (key) {
      out[key] = valB64 ? atob(valB64) : "";
    }
  }
  return out;
}

/**
 * Protocol-accurate Supabase Storage v1 + TUS 1.0.0 + HTTP 206 Byte-Range handler.
 * Enforces private bucket (no unsigned/public reads), single-object upload token scope,
 * upsert=false overwrite rejection, and signed URL expiry.
 */
function createLocalSupabaseStorageProtocolHandler(
  {
    serviceKey,
    now = () => Date.now(),
    uploadTokenTtlMs = 2 * 60 * 60 * 1000,
  }: {
    serviceKey: string;
    now?: () => number;
    uploadTokenTtlMs?: number;
  },
) {
  type UploadGrant = {
    bucket: string;
    objectPath: string;
    upsert: boolean;
    expiresAtMs: number;
    used: boolean;
  };
  type TusSession = {
    id: string;
    bucket: string;
    objectPath: string;
    uploadLength: number;
    buffer: Uint8Array;
    offset: number;
    expiresAtMs: number;
  };
  type DownloadGrant = {
    bucket: string;
    objectPath: string;
    expiresAtMs: number;
  };

  const privateObjects = new Map<string, Uint8Array>();
  const uploadGrants = new Map<string, UploadGrant>();
  const tusSessions = new Map<string, TusSession>();
  const downloadGrants = new Map<string, DownloadGrant>();
  let rangeGetCount = 0;

  async function handler(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;

    // 0. Block all public / unsigned direct reads on private bucket
    if (
      path.startsWith("/storage/v1/object/public/") ||
      path.startsWith("/storage/v1/object/authenticated/")
    ) {
      return new Response(
        JSON.stringify({
          statusCode: "400",
          error: "Bucket not public",
          message: "Bucket smartshop-media is private",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    // 1. Admin service_role: createSignedUploadUrl
    // POST /storage/v1/object/upload/sign/{bucket}/{objectPath}
    const uploadSignPrefix = "/storage/v1/object/upload/sign/";
    if (req.method === "POST" && path.startsWith(uploadSignPrefix)) {
      if (req.headers.get("Authorization") !== `Bearer ${serviceKey}`) {
        return new Response(JSON.stringify({ message: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      const rest = path.slice(uploadSignPrefix.length);
      const slashIdx = rest.indexOf("/");
      const bucket = decodeURIComponent(rest.slice(0, slashIdx));
      const objectPath = rest
        .slice(slashIdx + 1)
        .split("/")
        .map(decodeURIComponent)
        .join("/");
      const upsert = req.headers.get("x-upsert") === "true";

      if (!upsert && privateObjects.has(`${bucket}/${objectPath}`)) {
        return new Response(
          JSON.stringify({
            statusCode: "409",
            error: "Duplicate",
            message: "The resource already exists",
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }

      const token = `tus_grant_${crypto.randomUUID()}`;
      uploadGrants.set(token, {
        bucket,
        objectPath,
        upsert,
        expiresAtMs: now() + uploadTokenTtlMs,
        used: false,
      });

      return new Response(
        JSON.stringify({
          url: `/object/upload/sign/${bucket}/${objectPath}?token=${token}`,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    // 2. Admin service_role: createSignedUrl
    // POST /storage/v1/object/sign/{bucket}/{objectPath}
    const signPrefix = "/storage/v1/object/sign/";
    if (req.method === "POST" && path.startsWith(signPrefix)) {
      if (req.headers.get("Authorization") !== `Bearer ${serviceKey}`) {
        return new Response(JSON.stringify({ message: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      const rest = path.slice(signPrefix.length);
      const slashIdx = rest.indexOf("/");
      const bucket = decodeURIComponent(rest.slice(0, slashIdx));
      const objectPath = rest
        .slice(slashIdx + 1)
        .split("/")
        .map(decodeURIComponent)
        .join("/");
      const key = `${bucket}/${objectPath}`;
      if (!privateObjects.has(key)) {
        return new Response(
          JSON.stringify({
            statusCode: "404",
            error: "not_found",
            message: "Object not found",
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }
      const body = (await req.json()) as { expiresIn?: number };
      const ttlSec = Number(body.expiresIn ?? 60);
      const dlToken = `dl_grant_${crypto.randomUUID()}`;
      downloadGrants.set(dlToken, {
        bucket,
        objectPath,
        expiresAtMs: now() + ttlSec * 1000,
      });
      return new Response(
        JSON.stringify({
          signedURL: `/object/sign/${bucket}/${objectPath}?token=${dlToken}`,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    // 3. TUS 1.0.0 Resumable Upload Creation
    // POST /storage/v1/upload/resumable
    if (req.method === "POST" && path === "/storage/v1/upload/resumable") {
      if (req.headers.get("Tus-Resumable") !== "1.0.0") {
        return new Response("Precondition Failed", {
          status: 412,
          headers: { "Tus-Version": "1.0.0" },
        });
      }
      const signature = req.headers.get("x-signature") ??
        req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
      const grant = uploadGrants.get(signature);
      if (!grant) {
        return new Response(
          JSON.stringify({ message: "Invalid upload signature" }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        );
      }
      if (now() >= grant.expiresAtMs) {
        return new Response(
          JSON.stringify({ message: "Upload token expired" }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        );
      }

      const meta = parseTusMetadata(req.headers.get("Upload-Metadata"));
      if (
        meta.bucketName !== grant.bucket ||
        meta.objectName !== grant.objectPath
      ) {
        return new Response(
          JSON.stringify({
            message: "Token scope mismatch for bucket or objectName",
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        );
      }
      const objKey = `${grant.bucket}/${grant.objectPath}`;
      if (grant.used || (!grant.upsert && privateObjects.has(objKey))) {
        return new Response(
          JSON.stringify({ message: "Object already exists (upsert=false)" }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        );
      }

      const uploadLength = Number(req.headers.get("Upload-Length") ?? "-1");
      if (!Number.isSafeInteger(uploadLength) || uploadLength < 1) {
        return new Response("Invalid Upload-Length", { status: 400 });
      }

      grant.used = true;
      const uploadId = crypto.randomUUID();
      tusSessions.set(uploadId, {
        id: uploadId,
        bucket: grant.bucket,
        objectPath: grant.objectPath,
        uploadLength,
        buffer: new Uint8Array(uploadLength),
        offset: 0,
        expiresAtMs: grant.expiresAtMs,
      });

      return new Response(null, {
        status: 201,
        headers: {
          "Tus-Resumable": "1.0.0",
          Location: `${url.origin}/storage/v1/upload/resumable/${uploadId}`,
        },
      });
    }

    // 4. TUS 1.0.0 Offset Inquiry (HEAD) & Chunk Append (PATCH)
    const tusItemPrefix = "/storage/v1/upload/resumable/";
    if (path.startsWith(tusItemPrefix)) {
      const uploadId = path.slice(tusItemPrefix.length);
      const session = tusSessions.get(uploadId);
      if (!session || now() >= session.expiresAtMs) {
        return new Response("Upload session not found or expired", {
          status: 404,
          headers: { "Tus-Resumable": "1.0.0" },
        });
      }

      if (req.method === "HEAD") {
        return new Response(null, {
          status: 200,
          headers: {
            "Tus-Resumable": "1.0.0",
            "Upload-Offset": String(session.offset),
            "Upload-Length": String(session.uploadLength),
            "Cache-Control": "no-store",
          },
        });
      }

      if (req.method === "PATCH") {
        if (
          req.headers.get("Content-Type") !== "application/offset+octet-stream"
        ) {
          return new Response("Unsupported Media Type", { status: 415 });
        }
        const clientOffset = Number(req.headers.get("Upload-Offset") ?? "-1");
        if (clientOffset !== session.offset) {
          return new Response("Upload-Offset conflict", {
            status: 409,
            headers: { "Tus-Resumable": "1.0.0" },
          });
        }
        const chunk = new Uint8Array(await req.arrayBuffer());
        if (session.offset + chunk.byteLength > session.uploadLength) {
          return new Response("Chunk exceeds Upload-Length", { status: 413 });
        }
        session.buffer.set(chunk, session.offset);
        session.offset += chunk.byteLength;

        if (session.offset === session.uploadLength) {
          const objKey = `${session.bucket}/${session.objectPath}`;
          if (privateObjects.has(objKey)) {
            return new Response("Duplicate object", { status: 409 });
          }
          privateObjects.set(objKey, session.buffer);
          tusSessions.delete(uploadId);
        }

        return new Response(null, {
          status: 204,
          headers: {
            "Tus-Resumable": "1.0.0",
            "Upload-Offset": String(session.offset),
          },
        });
      }
    }

    // 5. Signed Object Download: HEAD & HTTP 206 Byte-Range GET
    if (
      (req.method === "HEAD" || req.method === "GET") &&
      path.startsWith(signPrefix)
    ) {
      const token = url.searchParams.get("token") ?? "";
      const grant = downloadGrants.get(token);
      if (!grant || now() >= grant.expiresAtMs) {
        return new Response(
          JSON.stringify({ message: "Invalid or expired signed URL token" }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        );
      }
      const rest = path.slice(signPrefix.length);
      const slashIdx = rest.indexOf("/");
      const bucket = decodeURIComponent(rest.slice(0, slashIdx));
      const objectPath = rest
        .slice(slashIdx + 1)
        .split("/")
        .map(decodeURIComponent)
        .join("/");
      if (bucket !== grant.bucket || objectPath !== grant.objectPath) {
        return new Response(
          JSON.stringify({ message: "Signed URL path scope mismatch" }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        );
      }
      const bytes = privateObjects.get(`${bucket}/${objectPath}`);
      if (!bytes) {
        return new Response("Not Found", { status: 404 });
      }

      const etag = '"' +
        Array.from(
          new Uint8Array(
            await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)),
          ),
        ).map((b) => b.toString(16).padStart(2, "0")).join("") + '"';
      if (req.headers.has("If-Match") && req.headers.get("If-Match") !== etag) {
        return new Response(null, { status: 412 });
      }
      if (req.method === "HEAD") {
        return new Response(null, {
          status: 200,
          headers: {
            ETag: etag,
            "Accept-Ranges": "bytes",
            "Content-Type": "video/mp4",
            "Content-Length": String(bytes.byteLength),
            "Cache-Control": "private, no-store",
          },
        });
      }

      const rangeHeader = req.headers.get("Range");
      if (!rangeHeader) {
        return new Response(bytes.slice().buffer, {
          status: 200,
          headers: {
            "Accept-Ranges": "bytes",
            "Content-Type": "video/mp4",
            "Content-Length": String(bytes.byteLength),
          },
        });
      }

      const m = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
      if (!m) {
        return new Response("Requested Range Not Satisfiable", {
          status: 416,
          headers: { "Content-Range": `bytes */${bytes.byteLength}` },
        });
      }
      const start = Number(m[1]);
      const end = m[2] ? Number(m[2]) : bytes.byteLength - 1;
      if (start < 0 || end < start || end >= bytes.byteLength) {
        return new Response("Requested Range Not Satisfiable", {
          status: 416,
          headers: { "Content-Range": `bytes */${bytes.byteLength}` },
        });
      }
      rangeGetCount++;
      const slice = bytes.slice(start, end + 1);
      return new Response(slice.buffer, {
        status: 206,
        headers: {
          "Accept-Ranges": "bytes",
          "Content-Type": "video/mp4",
          "Content-Range": `bytes ${start}-${end}/${bytes.byteLength}`,
          ETag: etag,
          "Content-Length": String(slice.byteLength),
        },
      });
    }

    return new Response("Not Found", { status: 404 });
  }

  return {
    handler,
    getRangeGetCount: () => rangeGetCount,
    hasObject: (bucket: string, objectPath: string) =>
      privateObjects.has(`${bucket}/${objectPath}`),
  };
}

async function performChunkedTusUpload(
  {
    fetchFn,
    uploadUrl,
    uploadToken,
    bucket,
    objectPath,
    bytes,
    chunkSize = 400,
    simulateResumeAfterFirstChunk = false,
  }: {
    fetchFn: typeof fetch;
    uploadUrl: string;
    uploadToken: string;
    bucket?: string;
    objectPath?: string;
    bytes: Uint8Array;
    chunkSize?: number;
    simulateResumeAfterFirstChunk?: boolean;
  },
): Promise<{ status: number; location?: string }> {
  const endpoint = new URL(uploadUrl);
  const grantBucket = endpoint.searchParams.get("bucketName");
  const grantObject = endpoint.searchParams.get("objectName");
  ok(grantBucket && grantObject);
  endpoint.searchParams.delete("bucketName");
  endpoint.searchParams.delete("objectName");
  const metadata = [
    `bucketName ${b64EncodeUtf8(bucket ?? grantBucket)}`,
    `objectName ${b64EncodeUtf8(objectPath ?? grantObject)}`,
    `contentType ${b64EncodeUtf8("video/mp4")}`,
  ].join(",");

  const createRes = await fetchFn(endpoint.href, {
    method: "POST",
    headers: {
      "Tus-Resumable": "1.0.0",
      "Upload-Length": String(bytes.byteLength),
      "Upload-Metadata": metadata,
      "x-signature": uploadToken,
      "x-upsert": "false",
    },
  });
  if (createRes.status !== 201) {
    return { status: createRes.status };
  }
  const location = createRes.headers.get("Location")!;
  ok(location);

  let offset = 0;
  let chunkIndex = 0;
  while (offset < bytes.byteLength) {
    const end = Math.min(offset + chunkSize, bytes.byteLength);
    const slice = bytes.slice(offset, end);
    const patchRes = await fetchFn(location, {
      method: "PATCH",
      headers: {
        "Tus-Resumable": "1.0.0",
        "Content-Type": "application/offset+octet-stream",
        "Upload-Offset": String(offset),
      },
      body: slice,
    });
    equal(patchRes.status, 204);
    chunkIndex++;

    if (simulateResumeAfterFirstChunk && chunkIndex === 1) {
      // Simulate mobile/web client network drop -> query server offset via TUS HEAD before resuming!
      const headRes = await fetchFn(location, {
        method: "HEAD",
        headers: { "Tus-Resumable": "1.0.0" },
      });
      equal(headRes.status, 200);
      offset = Number(headRes.headers.get("Upload-Offset"));
      equal(offset, end);
    } else {
      offset = Number(patchRes.headers.get("Upload-Offset"));
      equal(offset, end);
    }
  }

  return { status: 201, location };
}

// ---------------------------------------------------------------------------
// 1. Offline Protocol Test of createSupabaseVideoStorageAdapter (runs in test:foundation)
// ---------------------------------------------------------------------------

Deno.test("C.Storage Offline createSupabaseVideoStorageAdapter protocol check: private bucket, single-object TUS scope, overwrite rejection, expiry & Range verification", async () => {
  let clock = Date.UTC(2026, 11, 18, 14, 0, 0);
  const serviceKey = "service-role-test-key-offline";
  const proto = createLocalSupabaseStorageProtocolHandler({
    serviceKey,
    now: () => clock,
  });
  const fetchFn: typeof fetch = (input, init) =>
    proto.handler(
      input instanceof Request ? input : new Request(String(input), init),
    );

  const adapter = createSupabaseVideoStorageAdapter({
    projectUrl: "https://storage-proto.smartshop.test",
    serviceKey,
    bucket: DEFAULT_MEDIA_BUCKET,
    fetchImpl: fetchFn,
  });

  const shopId = "20000000-0000-4000-8000-000000000001";
  const vid1 = "60000000-0000-4000-8000-000000000081";
  const objectPath =
    `videos/${shopId}/${vid1}/${fastStartBytes.byteLength}.mp4`;

  // Before upload, inspectVideoObject returns exists: false
  const missing = await adapter.inspectVideoObject(objectPath);
  equal(missing.exists, false);

  // Create signed TUS upload grant
  const grant = await adapter.createSignedTusUpload(
    objectPath,
    new Date(clock + 1800_000).toISOString(),
  );
  equal(grant.transport, "tus");
  const destination = new URL(grant.upload_url);
  equal(destination.pathname, "/storage/v1/upload/resumable");
  equal(destination.searchParams.get("bucketName"), DEFAULT_MEDIA_BUCKET);
  equal(destination.searchParams.get("objectName"), objectPath);

  // Scope enforcement: trying to upload to a DIFFERENT objectPath with this token is rejected (403)
  const wrongPathAttempt = await performChunkedTusUpload({
    fetchFn,
    uploadUrl: grant.upload_url,
    uploadToken: grant.upload_token,
    bucket: DEFAULT_MEDIA_BUCKET,
    objectPath:
      `videos/${shopId}/60000000-0000-4000-8000-000000000099/${fastStartBytes.byteLength}.mp4`,
    bytes: fastStartBytes,
  });
  equal(wrongPathAttempt.status, 403);
  const wrongBucket = await performChunkedTusUpload({
    fetchFn,
    uploadUrl: grant.upload_url,
    uploadToken: grant.upload_token,
    bucket: "wrong-bucket",
    bytes: fastStartBytes,
  });
  equal(wrongBucket.status, 403);

  // Resumable chunked TUS upload (with TUS HEAD offset resume!) succeeds
  const uploaded = await performChunkedTusUpload({
    fetchFn,
    uploadUrl: grant.upload_url,
    uploadToken: grant.upload_token,
    bytes: fastStartBytes,
    chunkSize: 350,
    simulateResumeAfterFirstChunk: true,
  });
  equal(uploaded.status, 201);
  equal(proto.hasObject(DEFAULT_MEDIA_BUCKET, objectPath), true);

  // Single-use / no-overwrite enforcement: reusing the token or overwriting same path fails (409)
  const overwriteAttempt = await performChunkedTusUpload({
    fetchFn,
    uploadUrl: grant.upload_url,
    uploadToken: grant.upload_token,
    bucket: DEFAULT_MEDIA_BUCKET,
    objectPath,
    bytes: fastStartBytes,
  });
  equal(overwriteAttempt.status, 409);

  // Private bucket enforcement: direct public URL read without signed token is denied (400)
  const publicAttempt = await fetchFn(
    `https://storage-proto.smartshop.test/storage/v1/object/public/${DEFAULT_MEDIA_BUCKET}/${objectPath}`,
  );
  equal(publicAttempt.status, 400);

  // Real inspectVideoObject + verifyMp4Video reads ONLY HTTP 206 byte ranges!
  const inspected = await adapter.inspectVideoObject(objectPath);
  equal(inspected.exists, true);
  if (inspected.exists) {
    const verified = await verifyMp4Video(inspected, {
      declaredSizeBytes: fastStartBytes.byteLength,
    });
    equal(verified.valid, true);
    if (verified.valid) {
      equal(verified.videoCodec, "avc1");
      equal(verified.audioCodec, "mp4a");
    }
  }
  ok(proto.getRangeGetCount() >= 2);

  // H03: the signed grant itself is scoped and cannot begin a new upload after expiry.
  const expiredObject =
    `videos/${shopId}/${crypto.randomUUID()}/${fastStartBytes.byteLength}.mp4`;
  const expiredGrant = await adapter.createSignedTusUpload(
    expiredObject,
    new Date(clock + 1800_000).toISOString(),
  );
  clock += 7200_001;
  const expiredUpload = await performChunkedTusUpload({
    fetchFn,
    uploadUrl: expiredGrant.upload_url,
    uploadToken: expiredGrant.upload_token,
    bytes: fastStartBytes,
  });
  equal(expiredUpload.status, 401);

  // M01: reject a mismatched object version, total length, and oversized streamed response.
  for (const anomaly of ["etag", "total", "oversize"]) {
    const hostileRangeFetch: typeof fetch = async (input, init) => {
      const response = await fetchFn(input, init);
      if (response.status !== 206) return response;
      const headers = new Headers(response.headers);
      if (anomaly === "etag") headers.set("ETag", '"changed"');
      if (anomaly === "total") {
        headers.set(
          "Content-Range",
          headers.get("Content-Range")!.replace(/\/\d+$/, "/99999999"),
        );
      }
      if (anomaly === "oversize") {
        headers.delete("Content-Length");
        return new Response(new Uint8Array(17), { status: 206, headers });
      }
      return new Response(response.body, { status: 206, headers });
    };
    const hostileAdapter = createSupabaseVideoStorageAdapter({
      projectUrl: "https://storage-proto.smartshop.test",
      serviceKey,
      fetchImpl: hostileRangeFetch,
    });
    const object = await hostileAdapter.inspectVideoObject(objectPath);
    ok(object.exists);
    await rejects(() => object.readRange(0, 15), {
      name: "StorageUnavailableError",
    });
  }
  // Signed playback URL supports HTTP 206 byte-range seeking and expires after 300s TTL
  const signed = await adapter.createSignedPlayback(objectPath, 300);
  const seekRes = await fetchFn(signed.url, {
    method: "GET",
    headers: { Range: "bytes=0-127" },
  });
  equal(seekRes.status, 206);
  equal(
    seekRes.headers.get("Content-Range"),
    `bytes 0-127/${fastStartBytes.byteLength}`,
  );
  const seekBytes = new Uint8Array(await seekRes.arrayBuffer());
  deepEqual(seekBytes, fastStartBytes.slice(0, 128));

  // Advance clock past 300s TTL -> signed playback URL is rejected (403)
  clock += 301_000;
  const expiredSeek = await fetchFn(signed.url, {
    method: "GET",
    headers: { Range: "bytes=0-127" },
  });
  equal(expiredSeek.status, 403);
});

// ---------------------------------------------------------------------------
// 2. Live Loopback HTTP TUS 1.0.0 + HTTP 206 Range Gateway Test (with --allow-net=127.0.0.1)
// ---------------------------------------------------------------------------

const canBindLoopback =
  Deno.permissions.querySync({ name: "net", host: "127.0.0.1" }).state ===
    "granted";

Deno.test({
  name:
    "C.Storage Live Loopback HTTP TUS 1.0.0 + HTTP 206 Range playback through V1 -> TUS upload -> V2 -> V4 -> V7 -> seek & expiry (fast-start & tail-moov MP4)",
  ignore: !canBindLoopback,
  async fn() {
    let clock = Date.UTC(2026, 11, 18, 15, 0, 0);
    const serviceKey = "service-role-loopback-http-key";
    const proto = createLocalSupabaseStorageProtocolHandler({
      serviceKey,
      now: () => clock,
    });

    const storageAc = new AbortController();
    const storageServer = Deno.serve(
      {
        hostname: "127.0.0.1",
        port: 0,
        signal: storageAc.signal,
        onListen: () => {},
      },
      proto.handler,
    );
    const storageBaseUrl = `http://127.0.0.1:${storageServer.addr.port}`;
    const publicHttpsOrigin = "https://storage-loopback.smartshop.test";

    // Routes https://storage-loopback.smartshop.test over real loopback TCP HTTP to storageServer
    const loopbackStorageFetch: typeof fetch = (input, init) => {
      if (input instanceof Request) {
        const rewritten = input.url.replace(publicHttpsOrigin, storageBaseUrl);
        return fetch(new Request(rewritten, input), init);
      }
      const rewritten = String(input).replace(
        publicHttpsOrigin,
        storageBaseUrl,
      );
      return fetch(rewritten, init);
    };

    const realAdapter = createSupabaseVideoStorageAdapter({
      projectUrl: publicHttpsOrigin,
      serviceKey,
      bucket: DEFAULT_MEDIA_BUCKET,
      fetchImpl: loopbackStorageFetch,
    });

    const shopAId = "20000000-0000-4000-8000-000000000001";
    const prodAId = "40000000-0000-4000-8000-000000000001";
    const catId = "30000000-0000-4000-8000-000000000001";
    const sellerHeaders = await signedHeaders({ sub: authIds.buyerA });

    const cursor = await createCatalogCursor(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const quoteSigner = await createQuoteSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const quota = createMemoryQuotaStore({ now: () => clock });
    const db = createMockVideoDb({
      now: () => clock,
      shops: [{ id: shopAId, sellerId: authIds.buyerA, sellerActive: true }],
      products: [
        {
          id: prodAId,
          shopId: shopAId,
          categoryId: catId,
          categoryActive: true,
          name: "Áo thun xanh",
          priceAmount: "250000",
          status: "active",
          moderationHidden: false,
          inStock: true,
          images: [{
            id: "50000000-0000-4000-8000-000000000001",
            position: 0,
          }],
          createdAt: "2026-12-18T09:00:00.000000Z",
        },
      ],
    });

    const priv = createPrivateGateway({
      pool: db.pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      videoStorage: realAdapter,
      quota,
      allowedOrigins: ["https://app.smartshop.test"],
      basePath: "/api-v1-private",
      now: () => clock,
    });
    const pub = createPublicGateway({
      pool: db.pool,
      cursor,
      videoStorage: realAdapter,
      signImage: (p, i) =>
        Promise.resolve(`https://storage.smartshop.test/img/${p}/${i}`),
      allowedOrigins: ["https://app.smartshop.test"],
      basePath: "/api-v1-public",
    });

    const gwAc = new AbortController();
    const gwServer = Deno.serve(
      {
        hostname: "127.0.0.1",
        port: 0,
        signal: gwAc.signal,
        onListen: () => {},
      },
      (req) => {
        const u = new URL(req.url);
        return u.pathname.startsWith("/api-v1-public") ? pub(req) : priv(req);
      },
    );
    const gwBase = `http://127.0.0.1:${gwServer.addr.port}`;

    try {
      for (const fixtureBytes of [fastStartBytes, tailMoovBytes]) {
        // V1: Open upload session over real loopback HTTP
        const v1Res = await fetch(
          `${gwBase}/api-v1-private/seller/videos/upload-session`,
          {
            method: "POST",
            headers: {
              Authorization: sellerHeaders.get("Authorization")!,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              content_type: "video/mp4",
              size_bytes: fixtureBytes.byteLength,
            }),
          },
        );
        equal(v1Res.status, 201);
        const v1Body = await v1Res.json();
        const videoId = v1Body.data.video_id as string;
        const objectPath =
          `videos/${shopAId}/${videoId}/${fixtureBytes.byteLength}.mp4`;
        equal(
          new URL(v1Body.data.upload.upload_url).searchParams.get("objectName"),
          objectPath,
        );

        // Client uploads directly to Storage TUS endpoint over real loopback HTTP in chunks with TUS HEAD resume
        const tusRes = await performChunkedTusUpload({
          fetchFn: loopbackStorageFetch,
          uploadUrl: v1Body.data.upload.upload_url,
          uploadToken: v1Body.data.upload.upload_token,
          bytes: fixtureBytes,
          chunkSize: 300,
          simulateResumeAfterFirstChunk: true,
        });
        equal(tusRes.status, 201);

        // V2: Finalize triggers real HTTP HEAD + HTTP 206 Range reads through createSupabaseVideoStorageAdapter
        const v2Res = await fetch(`${gwBase}/api-v1-private/seller/videos`, {
          method: "POST",
          headers: {
            Authorization: sellerHeaders.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ video_id: videoId }),
        });
        equal(v2Res.status, 200);
        const v2Body = await v2Res.json();
        equal(v2Body.data.upload_status, "ready");

        // V4: Link product & publish
        const v4Res = await fetch(
          `${gwBase}/api-v1-private/seller/videos/${videoId}`,
          {
            method: "PATCH",
            headers: {
              Authorization: sellerHeaders.get("Authorization")!,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              caption: "Video thử nghiệm TUS + Range HTTP thật",
              product_ids: [prodAId],
              is_public: true,
            }),
          },
        );
        equal(v4Res.status, 200);

        // V7: Guest obtains 300s signed playback URL & seeks mid-stream via HTTP 206 Range
        const v7Res = await fetch(
          `${gwBase}/api-v1-public/videos/${videoId}/playback`,
        );
        equal(v7Res.status, 200);
        const v7Body = await v7Res.json();
        const playbackUrl = v7Body.data.url as string;
        ok(playbackUrl.startsWith(`${publicHttpsOrigin}/`));

        // Initial probe (bytes=0-63) + mid-file seek (bytes=500-899) over real loopback HTTP
        const probeRes = await loopbackStorageFetch(playbackUrl, {
          headers: { Range: "bytes=0-63" },
        });
        equal(probeRes.status, 206);
        deepEqual(
          new Uint8Array(await probeRes.arrayBuffer()),
          fixtureBytes.slice(0, 64),
        );

        const midSeekRes = await loopbackStorageFetch(playbackUrl, {
          headers: { Range: "bytes=500-899" },
        });
        equal(midSeekRes.status, 206);
        equal(
          midSeekRes.headers.get("Content-Range"),
          `bytes 500-899/${fixtureBytes.byteLength}`,
        );
        deepEqual(
          new Uint8Array(await midSeekRes.arrayBuffer()),
          fixtureBytes.slice(500, 900),
        );

        // Advance clock past 300s TTL -> live loopback HTTP signed playback URL expires (403)
        clock += 301_000;
        const expiredHttpRes = await loopbackStorageFetch(playbackUrl, {
          headers: { Range: "bytes=0-63" },
        });
        equal(expiredHttpRes.status, 403);
      }
    } finally {
      gwAc.abort();
      storageAc.abort();
      await gwServer.finished;
      await storageServer.finished;
    }
  },
});
