import type { Actor, createAuthVerifier } from "./auth.ts";
import type { createCatalogCursor } from "./catalog_cursor.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import { createRouter, type HandlerInput } from "./router.ts";
import {
  buildProductImagePath,
  type createImageTokenSigner,
  detectImageMimeFromBytes,
  isAllowedImageMime,
  MAX_IMAGE_BYTES,
  SIGNED_DOWNLOAD_TTL_SECONDS,
  type StorageAdapter,
  StorageUnavailableError,
  UPLOAD_SESSION_TTL_SECONDS,
} from "./storage.ts";
import { enforceQuota, type QuotaStore } from "./video_quota.ts";

export type ProductStatus = "draft" | "active" | "hidden";

export type SellerProductImage = {
  id: string;
  url: string;
  position: number;
};

export type SellerProduct = {
  id: string;
  shop_id: string;
  category_id: string;
  name: string;
  description: string | null;
  attributes: Record<string, unknown>;
  price_amount: string;
  stock_quantity: number;
  status: ProductStatus;
  moderation_hidden: boolean;
  images: SellerProductImage[];
};

type RawProductImage = {
  id: string;
  storage_path: string;
  position: number;
};

type RawSellerProduct = Omit<SellerProduct, "images"> & {
  images: RawProductImage[];
};

type RawSellerProductRow = RawSellerProduct & { sort_value: string };

type PatchImageInput =
  | { position: number; image_id: string }
  | { position: number; image_token: string };

type VerifiedImagePayload =
  | { position: number; image_id: string }
  | { position: number; storage_path: string };

type Cursor = Awaited<ReturnType<typeof createCatalogCursor>>;
type ImageTokenSigner = Awaited<ReturnType<typeof createImageTokenSigner>>;

function mapSqlError(error: DatabaseTransactionError): ApiError | undefined {
  switch (error.sqlState) {
    case "P0A01":
      return new ApiError("NOT_FOUND");
    case "P0C02":
      return new ApiError("FORBIDDEN");
    case "P0P01":
      return new ApiError("STOCK_CHANGED");
    case "P0O02":
      return new ApiError("STOCK_LIMIT_EXCEEDED");
    case "P0P02":
      return new ApiError("PRODUCT_NOT_READY");
    case "P0M01":
      return new ApiError("MEDIA_INVALID");
    case "22023":
      return new ApiError("VALIDATION_ERROR");
    case "42501":
    case "42883":
      return new ApiError("SERVICE_UNAVAILABLE");
    default:
      return undefined;
  }
}

function normalizePriceAmount(raw: string): string {
  return raw.replace(/^0+(?=\d)/, "");
}

function assertSafeHttpsUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ApiError("MEDIA_UNAVAILABLE");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new ApiError("MEDIA_UNAVAILABLE");
  }
  return parsed.href;
}

export function createSellerProductHandlers(
  {
    pool,
    cursor,
    storage,
    imageTokenSigner,
    quota,
    now = () => Date.now(),
  }: {
    pool: Parameters<typeof withActorTransaction>[0];
    cursor: Cursor;
    storage?: StorageAdapter;
    imageTokenSigner?: ImageTokenSigner;
    quota?: QuotaStore;
    now?: () => number;
  },
) {
  async function run<T>(
    actor: Actor,
    query: (sql: TransactionQuery) => Promise<T>,
  ) {
    try {
      return await withActorTransaction(pool, actor, query);
    } catch (error) {
      if (!(error instanceof DatabaseTransactionError)) throw error;
      const mapped = mapSqlError(error);
      if (mapped) throw mapped;
      throw error;
    }
  }

  async function signProductImages(
    images: readonly RawProductImage[],
  ): Promise<SellerProductImage[]> {
    if (images.length === 0) return [];
    if (!storage) throw new ApiError("MEDIA_UNAVAILABLE");
    try {
      return await Promise.all(
        images.map(async ({ id, storage_path, position }) => {
          const { url } = await storage.createSignedDownload(
            storage_path,
            SIGNED_DOWNLOAD_TTL_SECONDS,
          );
          return { id, url: assertSafeHttpsUrl(url), position };
        }),
      );
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof StorageUnavailableError) {
        throw new ApiError("MEDIA_UNAVAILABLE");
      }
      throw new ApiError("MEDIA_UNAVAILABLE");
    }
  }

  async function serializeProduct(
    raw: RawSellerProduct,
  ): Promise<SellerProduct> {
    const images = await signProductImages(raw.images ?? []);
    return {
      id: raw.id,
      shop_id: raw.shop_id,
      category_id: raw.category_id,
      name: raw.name,
      description: raw.description,
      attributes: raw.attributes,
      price_amount: raw.price_amount,
      stock_quantity: raw.stock_quantity,
      status: raw.status,
      moderation_hidden: raw.moderation_hidden,
      images,
    };
  }

  return {
    "GET /seller/products": async ({ actor, query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const status = typeof query.status === "string" ? query.status : null;
      const scope = `seller:products:v1:${
        status ?? "all"
      }:created_at-desc,id-desc`;
      const after = await cursor.read(scope, query.cursor);
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ rows: RawSellerProductRow[] }[]>`
          select app.list_seller_products(
            ${status}::text,
            ${limit}::integer,
            ${after?.[0] ?? null}::text::timestamptz,
            ${after?.[1] ?? null}::uuid
          ) as rows
        `,
      );
      const rows = result?.rows ?? [];
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const next_cursor = last && rows.length > limit
        ? await cursor.issue(scope, [last.sort_value, last.id])
        : null;
      const items = await Promise.all(page.map(serializeProduct));
      return { data: { items, next_cursor } };
    },

    "POST /seller/products": async ({ actor, body }: HandlerInput) => {
      if (!body) throw new ApiError("VALIDATION_ERROR");
      const name = body.name as string;
      const categoryId = (body.category_id as string).toLowerCase();
      const priceAmount = normalizePriceAmount(body.price_amount as string);
      const description = Object.hasOwn(body, "description")
        ? (body.description as string | null)
        : null;
      const attributes = Object.hasOwn(body, "attributes")
        ? (body.attributes as Record<string, unknown>)
        : {};

      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: RawSellerProduct }[]>`
          select app.create_seller_product(
            ${categoryId}::uuid,
            ${name}::text,
            ${priceAmount}::text::bigint,
            ${description}::text,
            ${JSON.stringify(attributes)}::text::jsonb
          ) as data
        `,
      );
      return { data: await serializeProduct(result.data) };
    },

    "POST /seller/products/{id}/image-upload-session": async (
      { actor, id, body }: HandlerInput,
    ) => {
      if (!id || !body) throw new ApiError("VALIDATION_ERROR");
      await enforceQuota(quota, "media_upload", actor.id, now());
      const contentType = body.content_type as string;
      const sizeBytes = body.size_bytes as number;

      // Verify ownership via RLS before MIME/Storage checks so foreign probes always receive 404.
      const [ownerRow] = await run(
        actor,
        (sql) =>
          sql<{ owner: { shop_id: string; product_id: string } }[]>`
          select app.assert_seller_product_owner(${id}::uuid) as owner
        `,
      );
      const owner = ownerRow.owner;

      if (!isAllowedImageMime(contentType) || sizeBytes > MAX_IMAGE_BYTES) {
        throw new ApiError("MEDIA_INVALID");
      }
      if (!storage || !imageTokenSigner) {
        throw new ApiError("MEDIA_UNAVAILABLE");
      }

      const storagePath = buildProductImagePath(
        owner.shop_id,
        owner.product_id,
        contentType,
      );

      let grant;
      try {
        grant = await storage.createSignedUpload(
          storagePath,
          UPLOAD_SESSION_TTL_SECONDS,
        );
      } catch (error) {
        if (error instanceof StorageUnavailableError) {
          throw new ApiError("MEDIA_UNAVAILABLE");
        }
        throw new ApiError("MEDIA_UNAVAILABLE");
      }

      const { imageToken } = await imageTokenSigner.issue(
        {
          shop_id: owner.shop_id,
          product_id: owner.product_id,
          storage_path: storagePath,
          content_type: contentType,
          max_size_bytes: sizeBytes,
        },
        now(),
      );

      return {
        data: {
          transport: grant.transport,
          upload_url: assertSafeHttpsUrl(grant.upload_url),
          upload_token: grant.upload_token,
          expires_at: grant.expires_at,
          image_token: imageToken,
        },
      };
    },

    "PATCH /seller/products/{id}": async (
      { actor, id, body }: HandlerInput,
    ) => {
      if (!id || !body || Object.keys(body).length === 0) {
        throw new ApiError("VALIDATION_ERROR");
      }

      const patch: Record<string, unknown> = {};
      if (Object.hasOwn(body, "name")) patch.name = body.name;
      if (Object.hasOwn(body, "category_id")) {
        patch.category_id = (body.category_id as string).toLowerCase();
      }
      if (Object.hasOwn(body, "price_amount")) {
        patch.price_amount = normalizePriceAmount(body.price_amount as string);
      }
      if (Object.hasOwn(body, "description")) {
        patch.description = body.description;
      }
      if (Object.hasOwn(body, "attributes")) patch.attributes = body.attributes;
      if (Object.hasOwn(body, "status")) patch.status = body.status;
      if (Object.hasOwn(body, "stock_quantity")) {
        patch.stock_quantity = body.stock_quantity;
        patch.expected_stock_quantity = body.expected_stock_quantity;
      }

      let verifiedImages: VerifiedImagePayload[] | null = null;
      if (Object.hasOwn(body, "images")) {
        const rawImages = body.images as PatchImageInput[];
        const hasNewTokens = rawImages.some((entry) =>
          "image_token" in entry && typeof entry.image_token === "string"
        );

        let owner: { shop_id: string; product_id: string } | undefined;
        if (hasNewTokens) {
          const [ownerRow] = await run(
            actor,
            (sql) =>
              sql<{ owner: { shop_id: string; product_id: string } }[]>`
              select app.assert_seller_product_owner(${id}::uuid) as owner
            `,
          );
          owner = ownerRow.owner;
          if (!storage || !imageTokenSigner) {
            throw new ApiError("MEDIA_UNAVAILABLE");
          }
        }

        verifiedImages = [];
        for (const entry of rawImages) {
          if ("image_id" in entry) {
            verifiedImages.push({
              position: entry.position,
              image_id: entry.image_id.toLowerCase(),
            });
            continue;
          }

          const tokenResult = await imageTokenSigner!.verify(
            entry.image_token,
            { shopId: owner!.shop_id, productId: owner!.product_id },
            now(),
          );
          if (tokenResult.status === "expired") {
            throw new ApiError("UPLOAD_EXPIRED");
          }
          if (tokenResult.status === "invalid") {
            throw new ApiError("MEDIA_INVALID");
          }

          let inspected;
          try {
            inspected = await storage!.inspectObject(
              tokenResult.payload.storage_path,
            );
          } catch (error) {
            if (error instanceof StorageUnavailableError) {
              throw new ApiError("MEDIA_UNAVAILABLE");
            }
            throw new ApiError("MEDIA_UNAVAILABLE");
          }

          if (!inspected.exists) {
            throw new ApiError("UPLOAD_INCOMPLETE");
          }
          if (
            inspected.sizeBytes < 1 ||
            inspected.sizeBytes > tokenResult.payload.max_size_bytes ||
            inspected.sizeBytes > MAX_IMAGE_BYTES
          ) {
            throw new ApiError("MEDIA_INVALID");
          }
          const detectedMime = detectImageMimeFromBytes(inspected.headBytes);
          if (
            !detectedMime || detectedMime !== tokenResult.payload.content_type
          ) {
            throw new ApiError("MEDIA_INVALID");
          }

          verifiedImages.push({
            position: entry.position,
            storage_path: tokenResult.payload.storage_path,
          });
        }
      }

      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: RawSellerProduct }[]>`
          select app.update_seller_product(
            ${id}::uuid,
            ${JSON.stringify(patch)}::text::jsonb,
            ${
            verifiedImages === null ? null : JSON.stringify(verifiedImages)
          }::text::jsonb
          ) as data
        `,
      );

      return { data: await serializeProduct(result.data) };
    },
  };
}

export function createSellerProductRouter(
  {
    pool,
    authenticate,
    cursor,
    storage,
    imageTokenSigner,
    allowedOrigins,
    maxBodyBytes,
    basePath,
    now,
  }: {
    pool: Parameters<typeof withActorTransaction>[0];
    authenticate: ReturnType<typeof createAuthVerifier>;
    cursor: Cursor;
    storage?: StorageAdapter;
    imageTokenSigner?: ImageTokenSigner;
    allowedOrigins: readonly string[];
    maxBodyBytes: number;
    basePath?: string;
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
      if (access !== "S") return false;
      try {
        const [result] = await withActorTransaction(
          pool,
          actor,
          (sql) =>
            sql<{ allowed: boolean }[]>`
            select app.seller_has_shop_access() as allowed
          `,
        );
        return result?.allowed === true;
      } catch (error) {
        if (error instanceof DatabaseTransactionError) {
          const mapped = mapSqlError(error);
          if (mapped) throw mapped;
        }
        throw error;
      }
    },
    handlers: createSellerProductHandlers({
      pool,
      cursor,
      storage,
      imageTokenSigner,
      now,
    }),
  });
}
