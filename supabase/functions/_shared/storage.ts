import { createClient } from "@supabase/supabase-js";

export const DEFAULT_MEDIA_BUCKET = "smartshop-media";
export const MAX_IMAGE_BYTES = 5_000_000;
export const UPLOAD_SESSION_TTL_SECONDS = 1800; // 30 minutes (API §12.1)
export const SIGNED_DOWNLOAD_TTL_SECONDS = 300; // 5 minutes (API §12.1)

export type AllowedImageMime = "image/jpeg" | "image/png";

const allowedImageExtensions: Record<AllowedImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
};

export function isAllowedImageMime(value: string): value is AllowedImageMime {
  return value === "image/jpeg" || value === "image/png";
}

export function detectImageMimeFromBytes(
  bytes: Uint8Array,
): AllowedImageMime | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  return null;
}

export function buildProductImagePath(
  shopId: string,
  productId: string,
  contentType: AllowedImageMime,
): string {
  const ext = allowedImageExtensions[contentType];
  return `shops/${shopId.toLowerCase()}/products/${productId.toLowerCase()}/${crypto.randomUUID()}.${ext}`;
}

export class StorageUnavailableError extends Error {
  constructor(message = "Storage backend unavailable.") {
    super(message);
    this.name = "StorageUnavailableError";
  }
}

export type SignedUploadGrant = {
  transport: "signed_upload";
  upload_url: string;
  upload_token: string;
  expires_at: string;
};

export type InspectedStorageObject =
  | { exists: false }
  | { exists: true; sizeBytes: number; headBytes: Uint8Array };

export interface StorageAdapter {
  createSignedUpload(
    objectPath: string,
    ttlSeconds?: number,
  ): Promise<SignedUploadGrant>;
  inspectObject(objectPath: string): Promise<InspectedStorageObject>;
  createSignedDownload(
    objectPath: string,
    ttlSeconds?: number,
  ): Promise<{ url: string; expires_at: string }>;
}

export type ImageTokenPayload = {
  v: 1;
  shop_id: string;
  product_id: string;
  storage_path: string;
  content_type: AllowedImageMime;
  max_size_bytes: number;
  exp: number;
};

export type ImageTokenVerifyResult =
  | { status: "valid"; payload: ImageTokenPayload }
  | { status: "expired" }
  | { status: "invalid" };

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(
    /=+$/,
    "",
  );
}

function fromBase64Url(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) return null;
  const padded = input.replaceAll("-", "+").replaceAll("_", "/") +
    "=".repeat((4 - (input.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function createImageTokenSigner(
  secret: Uint8Array<ArrayBuffer>,
  ttlSeconds = UPLOAD_SESSION_TTL_SECONDS,
) {
  if (secret.byteLength < 32) {
    throw new Error("Image token secret must be at least 32 bytes.");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    secret,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  async function signRaw(data: string): Promise<Uint8Array> {
    const sig = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(data),
    );
    return new Uint8Array(sig);
  }

  return {
    async issue(
      input: Omit<ImageTokenPayload, "v" | "exp">,
      nowMs = Date.now(),
    ): Promise<{ imageToken: string; expiresAt: string }> {
      const expSec = Math.floor(nowMs / 1000) + ttlSeconds;
      const payload: ImageTokenPayload = {
        v: 1,
        shop_id: input.shop_id.toLowerCase(),
        product_id: input.product_id.toLowerCase(),
        storage_path: input.storage_path,
        content_type: input.content_type,
        max_size_bytes: input.max_size_bytes,
        exp: expSec,
      };
      const encoded = toBase64Url(
        new TextEncoder().encode(JSON.stringify(payload)),
      );
      const mac = toBase64Url(await signRaw(encoded));
      return {
        imageToken: `${encoded}.${mac}`,
        expiresAt: new Date(expSec * 1000).toISOString(),
      };
    },

    async verify(
      token: string,
      expected: { shopId: string; productId: string },
      nowMs = Date.now(),
    ): Promise<ImageTokenVerifyResult> {
      const parts = token.split(".");
      if (parts.length !== 2) return { status: "invalid" };
      const [encoded, macB64] = parts;
      const givenMac = fromBase64Url(macB64);
      if (!givenMac) return { status: "invalid" };
      const expectedMac = await signRaw(encoded);
      if (!constantTimeEqual(givenMac, expectedMac)) {
        return { status: "invalid" };
      }

      const raw = fromBase64Url(encoded);
      if (!raw) return { status: "invalid" };
      let parsed: unknown;
      try {
        parsed = JSON.parse(new TextDecoder().decode(raw));
      } catch {
        return { status: "invalid" };
      }
      if (!parsed || typeof parsed !== "object") return { status: "invalid" };
      const p = parsed as Partial<ImageTokenPayload>;
      if (
        p.v !== 1 ||
        typeof p.shop_id !== "string" ||
        typeof p.product_id !== "string" ||
        typeof p.storage_path !== "string" ||
        !isAllowedImageMime(p.content_type ?? "") ||
        typeof p.max_size_bytes !== "number" ||
        !Number.isSafeInteger(p.max_size_bytes) ||
        p.max_size_bytes < 1 ||
        p.max_size_bytes > MAX_IMAGE_BYTES ||
        typeof p.exp !== "number" ||
        !Number.isSafeInteger(p.exp)
      ) {
        return { status: "invalid" };
      }
      const shopPrefix =
        `shops/${expected.shopId.toLowerCase()}/products/${expected.productId.toLowerCase()}/`;
      if (
        p.shop_id !== expected.shopId.toLowerCase() ||
        p.product_id !== expected.productId.toLowerCase() ||
        !p.storage_path.startsWith(shopPrefix) ||
        p.storage_path.includes("..")
      ) {
        return { status: "invalid" };
      }
      if (Math.floor(nowMs / 1000) >= p.exp) {
        return { status: "expired" };
      }
      return { status: "valid", payload: p as ImageTokenPayload };
    },
  };
}

export function createMemoryStorageAdapter(
  {
    baseUrl = "https://storage.smartshop.test",
    now = () => Date.now(),
  }: { baseUrl?: string; now?: () => number } = {},
) {
  const objects = new Map<string, Uint8Array>();
  const uploadGrants = new Map<
    string,
    { path: string; expiresAtMs: number; used: boolean }
  >();
  const downloadGrants = new Map<
    string,
    { path: string; expiresAtMs: number }
  >();
  let unavailable = false;

  const adapter: StorageAdapter & {
    setUnavailable(flag: boolean): void;
    seedObject(path: string, bytes: Uint8Array): void;
    uploadWithGrant(token: string, bytes: Uint8Array): { ok: true } | {
      ok: false;
      reason: "invalid" | "expired" | "conflict";
    };
    readSignedUrl(url: string): { ok: true; bytes: Uint8Array } | {
      ok: false;
      reason: "invalid" | "expired" | "missing";
    };
  } = {
    setUnavailable(flag: boolean) {
      unavailable = flag;
    },

    seedObject(path: string, bytes: Uint8Array) {
      objects.set(path, new Uint8Array(bytes));
    },

    createSignedUpload(
      objectPath: string,
      ttlSeconds = UPLOAD_SESSION_TTL_SECONDS,
    ) {
      if (unavailable) {
        return Promise.reject(new StorageUnavailableError());
      }
      const token = crypto.randomUUID();
      const expiresAtMs = now() + ttlSeconds * 1000;
      uploadGrants.set(token, { path: objectPath, expiresAtMs, used: false });
      return Promise.resolve({
        transport: "signed_upload" as const,
        upload_url: `${baseUrl}/upload/sign/${
          encodeURIComponent(objectPath)
        }?token=${token}`,
        upload_token: token,
        expires_at: new Date(expiresAtMs).toISOString(),
      });
    },

    uploadWithGrant(token: string, bytes: Uint8Array) {
      const grant = uploadGrants.get(token);
      if (!grant) return { ok: false as const, reason: "invalid" as const };
      if (now() >= grant.expiresAtMs) {
        return { ok: false as const, reason: "expired" as const };
      }
      // Enforce no-overwrite semantics (upsert: false).
      if (grant.used || objects.has(grant.path)) {
        return { ok: false as const, reason: "conflict" as const };
      }
      grant.used = true;
      objects.set(grant.path, new Uint8Array(bytes));
      return { ok: true as const };
    },

    inspectObject(objectPath: string) {
      if (unavailable) {
        return Promise.reject(new StorageUnavailableError());
      }
      const bytes = objects.get(objectPath);
      if (!bytes) return Promise.resolve({ exists: false as const });
      return Promise.resolve({
        exists: true as const,
        sizeBytes: bytes.byteLength,
        headBytes: bytes.slice(0, 16),
      });
    },

    createSignedDownload(
      objectPath: string,
      ttlSeconds = SIGNED_DOWNLOAD_TTL_SECONDS,
    ) {
      if (unavailable) {
        return Promise.reject(new StorageUnavailableError());
      }
      const token = crypto.randomUUID();
      const expiresAtMs = now() + ttlSeconds * 1000;
      downloadGrants.set(token, { path: objectPath, expiresAtMs });
      return Promise.resolve({
        url: `${baseUrl}/object/sign/${
          encodeURIComponent(objectPath)
        }?token=${token}`,
        expires_at: new Date(expiresAtMs).toISOString(),
      });
    },

    readSignedUrl(url: string) {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        return { ok: false as const, reason: "invalid" as const };
      }
      const token = parsed.searchParams.get("token");
      if (!token) return { ok: false as const, reason: "invalid" as const };
      const grant = downloadGrants.get(token);
      if (!grant) return { ok: false as const, reason: "invalid" as const };
      if (now() >= grant.expiresAtMs) {
        return { ok: false as const, reason: "expired" as const };
      }
      const bytes = objects.get(grant.path);
      if (!bytes) return { ok: false as const, reason: "missing" as const };
      return { ok: true as const, bytes };
    },
  };

  return adapter;
}

export function createSupabaseStorageAdapter(
  {
    projectUrl,
    serviceKey,
    bucket = DEFAULT_MEDIA_BUCKET,
  }: {
    projectUrl: string;
    serviceKey: string;
    bucket?: string;
  },
): StorageAdapter {
  const client = createClient(projectUrl, serviceKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
  const storage = client.storage.from(bucket);

  return {
    async createSignedUpload(
      objectPath: string,
      ttlSeconds = UPLOAD_SESSION_TTL_SECONDS,
    ) {
      const { data, error } = await storage.createSignedUploadUrl(objectPath, {
        upsert: false,
      });
      if (error || !data) {
        throw new StorageUnavailableError(error?.message);
      }
      return {
        transport: "signed_upload",
        upload_url: data.signedUrl,
        upload_token: data.token,
        expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      };
    },

    async inspectObject(objectPath: string) {
      const { data, error } = await storage.download(objectPath);
      if (error) {
        const msg = (error.message ?? "").toLowerCase();
        if (msg.includes("not found") || msg.includes("404")) {
          return { exists: false };
        }
        throw new StorageUnavailableError(error.message);
      }
      if (!data) return { exists: false };
      const buf = new Uint8Array(await data.arrayBuffer());
      return {
        exists: true,
        sizeBytes: buf.byteLength,
        headBytes: buf.slice(0, 16),
      };
    },

    async createSignedDownload(
      objectPath: string,
      ttlSeconds = SIGNED_DOWNLOAD_TTL_SECONDS,
    ) {
      const { data, error } = await storage.createSignedUrl(
        objectPath,
        ttlSeconds,
      );
      if (error || !data?.signedUrl) {
        throw new StorageUnavailableError(error?.message);
      }
      return {
        url: data.signedUrl,
        expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      };
    },
  };
}
