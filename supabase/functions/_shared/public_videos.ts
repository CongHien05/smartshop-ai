import { guestActor } from "./auth.ts";
import type { createCatalogCursor } from "./catalog_cursor.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import type { HandlerInput } from "./router.ts";
import { StorageUnavailableError } from "./storage.ts";
import {
  assertSafeHttpsUrl,
  mapVideoSqlError,
  normalizeUtcIso,
} from "./seller_videos.ts";
import {
  VIDEO_PLAYBACK_TTL_SECONDS,
  type VideoStorageAdapter,
} from "./video_storage.ts";

export type VideoCard = {
  id: string;
  caption: string | null;
  duration_ms: number;
  published_at: string;
  shop_id: string;
};

type PublicVideoFeedRow = {
  item: VideoCard;
  at: string;
};

type RawPublicVideoProductImage = {
  id: string;
  position: number;
};

type RawPublicVideoProduct = {
  id: string;
  shop_id: string;
  category_id: string;
  name: string;
  price_amount: string;
  in_stock: boolean;
  images?: RawPublicVideoProductImage[];
};

type PublicVideoProductRow = {
  item: RawPublicVideoProduct;
  at: string;
};

type Cursor = Awaited<ReturnType<typeof createCatalogCursor>>;

export function createPublicVideoHandlers(
  {
    pool,
    cursor,
    videoStorage,
    signImage,
  }: {
    pool: Parameters<typeof withActorTransaction>[0];
    cursor: Cursor;
    videoStorage?: VideoStorageAdapter;
    signImage?: (productId: string, imageId: string) => Promise<string>;
  },
) {
  async function read<T>(
    work: (sql: TransactionQuery) => Promise<T>,
  ): Promise<T> {
    try {
      return await withActorTransaction(pool, guestActor, work);
    } catch (error) {
      if (!(error instanceof DatabaseTransactionError)) throw error;
      if (error.sqlState === "42P01") {
        throw new ApiError("SERVICE_UNAVAILABLE");
      }
      const mapped = mapVideoSqlError(error);
      if (mapped) throw mapped;
      throw error;
    }
  }

  async function resolveThumbnailUrl(
    productId: string,
    images?: readonly RawPublicVideoProductImage[],
  ): Promise<string | null> {
    if (!signImage || !Array.isArray(images) || images.length === 0) {
      return null;
    }
    const sorted = [...images].sort((a, b) => a.position - b.position);
    const first = sorted[0];
    if (!first?.id) return null;
    try {
      const url = await signImage(productId, first.id);
      return assertSafeHttpsUrl(url);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError("MEDIA_UNAVAILABLE");
    }
  }

  return {
    // V6: GET /videos/feed -> 200 Page<VideoCard> (no playback URL or storage path)
    "GET /videos/feed": async ({ query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const scope = "public:videos:feed:v1:published_at-desc,id-desc";
      const after = await cursor.read(scope, query.cursor);

      const [row] = await read((sql) =>
        sql<{ result: PublicVideoFeedRow[] }[]>`
        select app.list_public_videos(
          ${limit + 1}::integer,
          ${after?.[0] ?? null}::text::timestamptz,
          ${after?.[1] ?? null}::uuid
        ) as result
      `
      );
      const rows = Array.isArray(row?.result) ? row.result : [];
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const next_cursor = last && rows.length > limit
        ? await cursor.issue(scope, [last.at, last.item.id.toLowerCase()])
        : null;
      const items: VideoCard[] = page.map(({ item }) => ({
        id: item.id.toLowerCase(),
        caption: item.caption ?? null,
        duration_ms: item.duration_ms,
        published_at: normalizeUtcIso(item.published_at),
        shop_id: item.shop_id.toLowerCase(),
      }));
      return { data: { items, next_cursor } };
    },

    // V7: GET /videos/{id}/playback -> 200 { url, expires_at } (re-checked before return)
    "GET /videos/{id}/playback": async ({ id }: HandlerInput) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      if (!videoStorage) {
        throw new ApiError("MEDIA_UNAVAILABLE");
      }

      const [initial] = await read((sql) =>
        sql<{ result: string | null }[]>`
        select app.resolve_public_video_path(${id}::uuid) as result
      `
      );
      const storagePath = initial?.result;
      if (!storagePath) {
        throw new ApiError("NOT_FOUND");
      }

      let signed;
      try {
        signed = await videoStorage.createSignedPlayback(
          storagePath,
          VIDEO_PLAYBACK_TTL_SECONDS,
        );
      } catch (error) {
        if (error instanceof StorageUnavailableError) {
          throw new ApiError("MEDIA_UNAVAILABLE");
        }
        throw new ApiError("MEDIA_UNAVAILABLE");
      }
      const safeUrl = assertSafeHttpsUrl(signed.url);
      const expiresAt = normalizeUtcIso(signed.expires_at);

      // Re-verify visibility and exact storage_path before returning the signed URL (AC12, contract #9).
      const [recheck] = await read((sql) =>
        sql<{ result: string | null }[]>`
        select app.resolve_public_video_path(${id}::uuid) as result
      `
      );
      if (!recheck?.result || recheck.result !== storagePath) {
        throw new ApiError("NOT_FOUND");
      }

      return {
        data: {
          url: safeUrl,
          expires_at: expiresAt,
        },
      };
    },

    // V8: GET /videos/{id}/products -> 200 Page<ProductCard> (Q6: empty 200 if products hidden)
    "GET /videos/{id}/products": async ({ id, query }: HandlerInput) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      const limit = query.limit ?? 20;
      const scope = JSON.stringify([
        "public:video:products:v1:created_at-desc,id-desc",
        id.toLowerCase(),
      ]);
      const after = await cursor.read(scope, query.cursor);

      const [row] = await read((sql) =>
        sql<{ result: PublicVideoProductRow[] }[]>`
        select app.list_public_video_products(
          ${id}::uuid,
          ${limit + 1}::integer,
          ${after?.[0] ?? null}::text::timestamptz,
          ${after?.[1] ?? null}::uuid
        ) as result
      `
      );
      const rows = Array.isArray(row?.result) ? row.result : [];
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const next_cursor = last && rows.length > limit
        ? await cursor.issue(scope, [last.at, last.item.id.toLowerCase()])
        : null;
      const items = await Promise.all(
        page.map(async ({ item }) => {
          const productId = item.id.toLowerCase();
          const thumbnailUrl = await resolveThumbnailUrl(
            productId,
            item.images,
          );
          return {
            id: productId,
            shop_id: item.shop_id.toLowerCase(),
            category_id: item.category_id.toLowerCase(),
            name: item.name,
            price_amount: item.price_amount,
            thumbnail_url: thumbnailUrl,
            in_stock: item.in_stock === true,
          };
        }),
      );
      return { data: { items, next_cursor } };
    },
  };
}
