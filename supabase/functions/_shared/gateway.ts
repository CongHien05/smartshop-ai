import { createAddressHandlers } from "./addresses.ts";
import { createAdminHandlers } from "./admin.ts";
import {
  createPrivateReviewHandlers,
  createPublicReviewHandlers,
} from "./reviews.ts";
import {
  type AiProvider,
  createAiChatHandlers,
  createGeminiAiProvider,
  DEFAULT_AI_TIMEOUT_MS,
} from "./ai_chat.ts";
import { createAuthVerifier, guestActor } from "./auth.ts";
import { recommendationHandler } from "./recommendations.ts";
import popularitySnapshot from "./recommendation_popularity.json" with {
  type: "json",
};
import type { Popularity } from "./recommendation_model.ts";
import { createCartHandlers } from "./cart.ts";
import { createPublicCatalogHandlers } from "./catalog_access.ts";
import { createCatalogCursor } from "./catalog_cursor.ts";
import { createCheckoutHandlers } from "./checkout.ts";
import {
  createRuntimePool,
  DatabaseTransactionError,
  withActorTransaction,
} from "./db.ts";
import { ApiError, errorResponse, responseHeaders } from "./http.ts";
import { createIdentityHandlers } from "./identity.ts";
import { createManagementHandlers } from "./management.ts";
import { createOrdersHandlers } from "./orders.ts";
import { createPublicVideoHandlers } from "./public_videos.ts";
import { createQuoteSigner } from "./quote_token.ts";
import { createRouter } from "./router.ts";
import { createSellerProductHandlers } from "./seller_products.ts";
import { createSellerVideoHandlers } from "./seller_videos.ts";
import {
  createImageTokenSigner,
  createSupabaseStorageAdapter,
  DEFAULT_MEDIA_BUCKET,
  SIGNED_DOWNLOAD_TTL_SECONDS,
  type StorageAdapter,
} from "./storage.ts";
import {
  createFailClosedQuotaStore,
  createRedisRestQuotaStore,
  type QuotaStore,
} from "./video_quota.ts";
import {
  createSupabaseVideoStorageAdapter,
  type VideoStorageAdapter,
} from "./video_storage.ts";

type Cursor = Awaited<ReturnType<typeof createCatalogCursor>>;
type QuoteSigner = Awaited<ReturnType<typeof createQuoteSigner>>;
type ImageTokenSigner = Awaited<ReturnType<typeof createImageTokenSigner>>;
type EnvReader = (name: string) => string | undefined;

const defaultMaxBodyBytes = 65536;

export function parseAllowedOrigins(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw.split(",").map((part) => part.trim()).filter(Boolean);
}

export function extractProjectRef(
  projectRef?: string,
  supabaseUrl?: string,
): string {
  const trimmedRef = projectRef?.trim();
  if (trimmedRef && /^[a-z0-9]{20}$/.test(trimmedRef)) return trimmedRef;
  const trimmedUrl = supabaseUrl?.trim();
  if (trimmedUrl) {
    let parsed: URL;
    try {
      parsed = new URL(trimmedUrl);
    } catch {
      throw new Error("Invalid SUPABASE_URL.");
    }
    const match = /^([a-z0-9]{20})\.supabase\.co$/i.exec(parsed.hostname);
    if (parsed.protocol === "https:" && match) {
      return match[1].toLowerCase();
    }
  }
  throw new Error("Missing or invalid Supabase project reference.");
}

function createPublicImageSigner(
  pool: Parameters<typeof withActorTransaction>[0],
  storage?: StorageAdapter,
) {
  return (storage
    ? async (productId: string, imageId: string) => {
      const [row] = await withActorTransaction(
        pool,
        guestActor,
        (sql) =>
          sql<{ path: string | null }[]>`
          select app.resolve_public_product_image_path(
            ${productId}::uuid,
            ${imageId}::uuid
          ) as path
        `,
      );
      if (!row?.path) throw new ApiError("MEDIA_UNAVAILABLE");
      const signed = await storage.createSignedDownload(
        row.path,
        SIGNED_DOWNLOAD_TTL_SECONDS,
      );
      return signed.url;
    }
    : undefined);
}

export function createPublicGateway(
  {
    pool,
    cursor,
    signImage,
    storage,
    videoStorage,
    allowedOrigins,
    maxBodyBytes = defaultMaxBodyBytes,
    basePath,
  }: {
    pool: Parameters<typeof withActorTransaction>[0];
    cursor: Cursor;
    signImage?: (productId: string, imageId: string) => Promise<string>;
    storage?: StorageAdapter;
    videoStorage?: VideoStorageAdapter;
    allowedOrigins: readonly string[];
    maxBodyBytes?: number;
    basePath?: string;
  },
) {
  const effectiveSignImage = signImage ??
    createPublicImageSigner(pool, storage);

  return createRouter({
    surface: "public",
    allowedOrigins,
    maxBodyBytes,
    basePath,
    handlers: {
      ...createPublicReviewHandlers({ pool, cursor }),
      ...createPublicCatalogHandlers({
        pool,
        cursor,
        signImage: effectiveSignImage,
      }),
      ...createPublicVideoHandlers({
        pool,
        cursor,
        videoStorage,
        signImage: effectiveSignImage,
      }),
    },
  });
}

export function createPrivateGateway(
  {
    pool,
    authenticate,
    cursor,
    quoteSigner,
    storage,
    videoStorage,
    imageTokenSigner,
    quota,
    aiProvider,
    aiTimeoutMs = DEFAULT_AI_TIMEOUT_MS,
    allowedOrigins,
    maxBodyBytes = defaultMaxBodyBytes,
    basePath,
    retryAfterSeconds = 2,
    now = () => Date.now(),
  }: {
    pool: Parameters<typeof withActorTransaction>[0];
    authenticate: ReturnType<typeof createAuthVerifier>;
    cursor: Cursor;
    quoteSigner: QuoteSigner;
    storage?: StorageAdapter;
    videoStorage?: VideoStorageAdapter;
    imageTokenSigner?: ImageTokenSigner;
    quota?: QuotaStore;
    aiProvider?: AiProvider;
    aiTimeoutMs?: number;
    allowedOrigins: readonly string[];
    maxBodyBytes?: number;
    basePath?: string;
    retryAfterSeconds?: number;
    now?: () => number;
  },
) {
  return createRouter({
    surface: "private",
    authenticate,
    allowedOrigins,
    maxBodyBytes,
    basePath,
    isActive: async (actor) => {
      try {
        const [result] = await withActorTransaction(
          pool,
          actor,
          (sql) =>
            sql<
              { active: boolean }[]
            >`select app.session_account_active() as active`,
        );
        return result?.active === true;
      } catch (error) {
        if (error instanceof DatabaseTransactionError) {
          throw new ApiError("SERVICE_UNAVAILABLE");
        }
        throw error;
      }
    },
    authorize: async (actor, access) => {
      try {
        if (access === "C") {
          const [result] = await withActorTransaction(
            pool,
            actor,
            (sql) =>
              sql<{ allowed: boolean }[]>`
              select app.cart_has_buyer_access() as allowed
            `,
          );
          return result?.allowed === true;
        }
        if (access === "S") {
          const [result] = await withActorTransaction(
            pool,
            actor,
            (sql) =>
              sql<{ allowed: boolean }[]>`
              select app.seller_has_shop_access() as allowed
            `,
          );
          return result?.allowed === true;
        }
        if (access === "A") {
          const [result] = await withActorTransaction(
            pool,
            actor,
            (sql) =>
              sql<{ allowed: boolean }[]>`
              select app.admin_has_access() as allowed
            `,
          );
          return result?.allowed === true;
        }
        return false;
      } catch (error) {
        if (
          error instanceof DatabaseTransactionError &&
          (error.sqlState === "42501" || error.sqlState === "42883")
        ) {
          throw new ApiError("SERVICE_UNAVAILABLE");
        }
        throw error;
      }
    },
    handlers: {
      "GET /recommendations": recommendationHandler({
        pool,
        quota,
        now,
        popularity: popularitySnapshot as Popularity | null,
      }),
      ...createIdentityHandlers({ pool }),
      ...createSellerProductHandlers({
        pool,
        cursor,
        storage,
        imageTokenSigner,
        quota,
        now,
      }),
      ...createSellerVideoHandlers({
        pool,
        cursor,
        videoStorage,
        quota,
        now,
      }),
      ...createCartHandlers({ pool }),
      ...createAddressHandlers({ pool, cursor }),
      ...createCheckoutHandlers({
        pool,
        quoteSigner,
        quota,
        retryAfterSeconds,
        now,
      }),
      ...createOrdersHandlers({ pool, cursor }),
      ...createAdminHandlers({ pool, cursor }),
      ...createManagementHandlers({ pool, cursor }),
      ...createPrivateReviewHandlers({ pool, cursor }),
      ...createAiChatHandlers({
        pool,
        aiProvider,
        signImage: createPublicImageSigner(pool, storage),
        quota,
        timeoutMs: aiTimeoutMs,
        now,
      }),
    },
  });
}

function readPublishableKey(readEnv: EnvReader): string {
  const raw = readEnv("SUPABASE_PUBLISHABLE_KEYS");
  const single = readEnv("SUPABASE_PUBLISHABLE_KEY");
  if (raw === undefined) return single ?? "";

  const invalid = new Error("Cấu hình khóa công khai không hợp lệ.");
  let keys: unknown;
  try {
    keys = JSON.parse(raw);
  } catch {
    // Lỗi phân tích JSON có thể chứa một phần khóa.
    throw invalid;
  }
  if (
    !keys || typeof keys !== "object" || Array.isArray(keys) ||
    !("default" in keys) || !Object.hasOwn(keys, "default") ||
    typeof keys.default !== "string" ||
    Object.values(keys).some((key) =>
      typeof key !== "string" || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)
    ) ||
    (single !== undefined && single !== keys.default)
  ) throw invalid;
  return keys.default;
}

function secretBytes(
  raw: string | undefined,
  name: string,
): Uint8Array<ArrayBuffer> {
  if (!raw || raw.trim().length < 32) {
    throw new Error(`Missing or weak secret: ${name}`);
  }
  const encoded = new TextEncoder().encode(raw);
  const copy = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  copy.set(encoded);
  return copy;
}

export function createFailClosedHandler(): (request: Request) => Response {
  return () =>
    errorResponse(responseHeaders(), new ApiError("SERVICE_UNAVAILABLE"));
}

function tryLoadStorageFromEnv(
  readEnv: EnvReader,
): StorageAdapter | undefined {
  const projectUrl = readEnv("SUPABASE_URL")?.trim();
  const serviceKey = readEnv("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  if (!projectUrl || !serviceKey) return undefined;
  return createSupabaseStorageAdapter({
    projectUrl,
    serviceKey,
    bucket: readEnv("SMARTSHOP_MEDIA_BUCKET")?.trim() || DEFAULT_MEDIA_BUCKET,
  });
}

function tryLoadVideoStorageFromEnv(
  readEnv: EnvReader,
): VideoStorageAdapter | undefined {
  const projectUrl = readEnv("SUPABASE_URL")?.trim();
  const serviceKey = readEnv("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  if (!projectUrl || !serviceKey) return undefined;
  return createSupabaseVideoStorageAdapter({
    projectUrl,
    serviceKey,
    bucket: readEnv("SMARTSHOP_MEDIA_BUCKET")?.trim() || DEFAULT_MEDIA_BUCKET,
  });
}

export function tryLoadQuotaFromEnv(readEnv: EnvReader): QuotaStore {
  const restUrl = readEnv("SMARTSHOP_REDIS_REST_URL")?.trim();
  const restToken = readEnv("SMARTSHOP_REDIS_REST_TOKEN")?.trim();
  if (!restUrl || !restToken) {
    // Production entrypoints NEVER fall back to per-instance memory rate limiting.
    return createFailClosedQuotaStore(
      "Q3 distributed Redis quota store is not configured.",
    );
  }
  const projectRef = extractProjectRef(
    readEnv("SMARTSHOP_PROJECT_REF"),
    readEnv("SUPABASE_URL"),
  );
  const keyPrefix = `${
    readEnv("SMARTSHOP_REDIS_KEY_PREFIX")?.trim() || "smartshop:quota:v1"
  }:${projectRef}`;
  return createRedisRestQuotaStore({ restUrl, restToken, keyPrefix });
}

export function tryLoadAiProviderFromEnv(
  readEnv: EnvReader,
): AiProvider | undefined {
  const apiKey = readEnv("SMARTSHOP_GEMINI_API_KEY")?.trim();
  const model = readEnv("SMARTSHOP_GEMINI_MODEL")?.trim();
  if (!apiKey || !model) return undefined;
  const baseUrl = readEnv("SMARTSHOP_GEMINI_BASE_URL")?.trim() || undefined;
  return createGeminiAiProvider({ apiKey, model, baseUrl });
}

export async function loadPublicGatewayFromEnv(
  readEnv: EnvReader = (name) => Deno.env.get(name),
  basePath = "/api-v1-public",
) {
  const dbUrl = readEnv("SMARTSHOP_DB_URL");
  if (!dbUrl) throw new Error("Missing SMARTSHOP_DB_URL.");
  const cursor = await createCatalogCursor(
    secretBytes(readEnv("SMARTSHOP_CURSOR_SECRET"), "SMARTSHOP_CURSOR_SECRET"),
  );
  const allowedOrigins = parseAllowedOrigins(
    readEnv("SMARTSHOP_ALLOWED_ORIGINS"),
  );
  const storage = tryLoadStorageFromEnv(readEnv);
  const videoStorage = tryLoadVideoStorageFromEnv(readEnv);
  const pool = createRuntimePool(dbUrl);
  return createPublicGateway({
    pool,
    cursor,
    storage,
    videoStorage,
    allowedOrigins,
    basePath,
  });
}

export async function loadPrivateGatewayFromEnv(
  readEnv: EnvReader = (name) => Deno.env.get(name),
  basePath = "/api-v1-private",
) {
  const dbUrl = readEnv("SMARTSHOP_DB_URL");
  if (!dbUrl) throw new Error("Missing SMARTSHOP_DB_URL.");
  const projectRef = extractProjectRef(
    readEnv("SMARTSHOP_PROJECT_REF"),
    readEnv("SUPABASE_URL"),
  );
  const publishableKey = readPublishableKey(readEnv);
  const authenticate = createAuthVerifier(projectRef, publishableKey);
  const cursor = await createCatalogCursor(
    secretBytes(readEnv("SMARTSHOP_CURSOR_SECRET"), "SMARTSHOP_CURSOR_SECRET"),
  );
  const quoteSigner = await createQuoteSigner(
    secretBytes(readEnv("SMARTSHOP_QUOTE_SECRET"), "SMARTSHOP_QUOTE_SECRET"),
  );
  const imageTokenSecret = readEnv("SMARTSHOP_IMAGE_TOKEN_SECRET") ??
    readEnv("SMARTSHOP_QUOTE_SECRET");
  const imageTokenSigner = await createImageTokenSigner(
    secretBytes(imageTokenSecret, "SMARTSHOP_IMAGE_TOKEN_SECRET"),
  );
  const storage = tryLoadStorageFromEnv(readEnv);
  const videoStorage = tryLoadVideoStorageFromEnv(readEnv);
  const quota = tryLoadQuotaFromEnv(readEnv);
  const aiProvider = tryLoadAiProviderFromEnv(readEnv);
  const allowedOrigins = parseAllowedOrigins(
    readEnv("SMARTSHOP_ALLOWED_ORIGINS"),
  );
  const pool = createRuntimePool(dbUrl);
  return createPrivateGateway({
    pool,
    authenticate,
    cursor,
    quoteSigner,
    storage,
    videoStorage,
    imageTokenSigner,
    quota,
    aiProvider,
    allowedOrigins,
    basePath,
  });
}
