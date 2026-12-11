import postgres from "postgres";
import { createAddressHandlers } from "./addresses.ts";
import { createAdminHandlers } from "./admin.ts";
import { createAuthVerifier, guestActor } from "./auth.ts";
import { createCartHandlers } from "./cart.ts";
import { createPublicCatalogHandlers } from "./catalog_access.ts";
import { createCatalogCursor } from "./catalog_cursor.ts";
import { createCheckoutHandlers } from "./checkout.ts";
import { DatabaseTransactionError, withActorTransaction } from "./db.ts";
import { ApiError, errorResponse, responseHeaders } from "./http.ts";
import { createIdentityHandlers } from "./identity.ts";
import { createOrdersHandlers } from "./orders.ts";
import { createQuoteSigner } from "./quote_token.ts";
import { createRouter } from "./router.ts";
import { createSellerProductHandlers } from "./seller_products.ts";
import {
  createImageTokenSigner,
  createSupabaseStorageAdapter,
  DEFAULT_MEDIA_BUCKET,
  SIGNED_DOWNLOAD_TTL_SECONDS,
  type StorageAdapter,
} from "./storage.ts";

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

export function createPublicGateway(
  {
    pool,
    cursor,
    signImage,
    storage,
    allowedOrigins,
    maxBodyBytes = defaultMaxBodyBytes,
    basePath,
  }: {
    pool: Parameters<typeof withActorTransaction>[0];
    cursor: Cursor;
    signImage?: (productId: string, imageId: string) => Promise<string>;
    storage?: StorageAdapter;
    allowedOrigins: readonly string[];
    maxBodyBytes?: number;
    basePath?: string;
  },
) {
  const effectiveSignImage = signImage ??
    (storage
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

  return createRouter({
    surface: "public",
    allowedOrigins,
    maxBodyBytes,
    basePath,
    handlers: createPublicCatalogHandlers({
      pool,
      cursor,
      signImage: effectiveSignImage,
    }),
  });
}

export function createPrivateGateway(
  {
    pool,
    authenticate,
    cursor,
    quoteSigner,
    storage,
    imageTokenSigner,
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
    imageTokenSigner?: ImageTokenSigner;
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
      ...createIdentityHandlers({ pool }),
      ...createSellerProductHandlers({
        pool,
        cursor,
        storage,
        imageTokenSigner,
        now,
      }),
      ...createCartHandlers({ pool }),
      ...createAddressHandlers({ pool, cursor }),
      ...createCheckoutHandlers({ pool, quoteSigner, retryAfterSeconds, now }),
      ...createOrdersHandlers({ pool, cursor }),
      ...createAdminHandlers({ pool, cursor }),
    },
  });
}

function openRuntimePool(dbUrl: string) {
  return postgres(dbUrl, {
    max: 5,
    fetch_types: false,
    prepare: false,
    onnotice: () => {},
  });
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

export async function loadPublicGatewayFromEnv(
  readEnv: EnvReader = (name) => Deno.env.get(name),
  basePath = "/api-v1-public",
) {
  const dbUrl = readEnv("SMARTSHOP_DB_URL") ?? readEnv("SUPABASE_DB_URL");
  if (!dbUrl) throw new Error("Missing SMARTSHOP_DB_URL.");
  const cursor = await createCatalogCursor(
    secretBytes(readEnv("SMARTSHOP_CURSOR_SECRET"), "SMARTSHOP_CURSOR_SECRET"),
  );
  const allowedOrigins = parseAllowedOrigins(
    readEnv("SMARTSHOP_ALLOWED_ORIGINS"),
  );
  const storage = tryLoadStorageFromEnv(readEnv);
  const pool = openRuntimePool(dbUrl);
  return createPublicGateway({
    pool,
    cursor,
    storage,
    allowedOrigins,
    basePath,
  });
}

export async function loadPrivateGatewayFromEnv(
  readEnv: EnvReader = (name) => Deno.env.get(name),
  basePath = "/api-v1-private",
) {
  const dbUrl = readEnv("SMARTSHOP_DB_URL") ?? readEnv("SUPABASE_DB_URL");
  if (!dbUrl) throw new Error("Missing SMARTSHOP_DB_URL.");
  const projectRef = extractProjectRef(
    readEnv("SMARTSHOP_PROJECT_REF"),
    readEnv("SUPABASE_URL"),
  );
  const publishableKey = readEnv("SUPABASE_PUBLISHABLE_KEY") ?? "";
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
  const allowedOrigins = parseAllowedOrigins(
    readEnv("SMARTSHOP_ALLOWED_ORIGINS"),
  );
  const pool = openRuntimePool(dbUrl);
  return createPrivateGateway({
    pool,
    authenticate,
    cursor,
    quoteSigner,
    storage,
    imageTokenSigner,
    allowedOrigins,
    basePath,
  });
}
