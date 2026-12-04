import { guestActor } from "./auth.ts";
import { type CatalogPosition, createCatalogCursor } from "./catalog_cursor.ts";
import {
  type ImageRow,
  type ProductFilters,
  type ProductRow,
  readCategories,
  readProducts,
} from "./catalog_repository.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import type { HandlerInput } from "./router.ts";

export type CatalogRead = <T>(
  work: (sql: TransactionQuery) => Promise<T>,
) => Promise<T>;
// A server-owned Storage adapter accepts only the object selected by the repository.
type SignImage = (storagePath: string) => Promise<string>;
type Cursor = Awaited<ReturnType<typeof createCatalogCursor>>;

function categoryCard(row: { id: string; name: string; slug: string }) {
  return { id: row.id, name: row.name, slug: row.slug };
}

async function imageResponse(image: ImageRow, signImage: SignImage) {
  try {
    const url = new URL(await signImage(image.storage_path));
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new Error();
    }
    return { id: image.id, url: url.href, position: image.position };
  } catch {
    throw new ApiError("MEDIA_UNAVAILABLE");
  }
}

function productCard(row: ProductRow, thumbnailUrl: string | null) {
  return {
    id: row.id,
    shop_id: row.shop_id,
    category_id: row.category_id,
    name: row.name,
    price_amount: row.price_amount,
    thumbnail_url: thumbnailUrl,
    in_stock: row.in_stock,
  };
}

function productFilters(query: HandlerInput["query"]): ProductFilters {
  // The router checks types, UUIDs, integer bounds and min <= max.
  const str = (key: string) =>
    typeof query[key] === "string" ? query[key] as string : null;
  const amount = (key: string) => str(key)?.replace(/^0+(?=\d)/, "") ?? null;
  const q = str("q")?.trim() || null;
  if (q?.includes("\0")) throw new ApiError("VALIDATION_ERROR");
  return {
    q,
    categoryId: str("category_id")?.toLowerCase() ?? null,
    minPrice: amount("min_price"),
    maxPrice: amount("max_price"),
  };
}

async function readPage<Row, Item>(
  cursor: Cursor,
  scope: string,
  limit: number,
  token: string | undefined,
  read: (after: CatalogPosition | null) => Promise<readonly Row[]>,
  position: (row: Row) => CatalogPosition,
  map: (row: Row) => Item | Promise<Item>,
) {
  const rows = await read(await cursor.read(scope, token));
  const page = rows.slice(0, limit);
  const next_cursor = rows.length > limit
    ? await cursor.issue(scope, position(page[page.length - 1]))
    : null;
  return { data: { items: await Promise.all(page.map(map)), next_cursor } };
}

export function createCatalogHandlers(
  { read, cursor, signImage }: {
    read: CatalogRead;
    cursor: Cursor;
    signImage: SignImage;
  },
) {
  return {
    "GET /categories": ({ query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      return readPage(
        cursor,
        "categories:v1:name-c-asc,id-asc",
        limit,
        query.cursor,
        (after) => read((sql) => readCategories(sql, { limit, after })),
        (row) => [row.name, row.id],
        categoryCard,
      );
    },
    "GET /products": ({ query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const filters = productFilters(query);
      const scope = JSON.stringify([
        "products:v1:created_at-desc,id-desc",
        filters,
      ]);
      return readPage(
        cursor,
        scope,
        limit,
        query.cursor,
        (after) =>
          read((sql) => readProducts(sql, { page: { limit, after }, filters })),
        (row) => [row.sort_value, row.id],
        async (row) =>
          productCard(
            row,
            row.images[0]
              ? (await imageResponse(row.images[0], signImage)).url
              : null,
          ),
      );
    },
    "GET /products/{id}": async ({ id }: HandlerInput) => {
      // The shared router validates and normalizes the path UUID before calling us.
      if (!id) throw new ApiError("VALIDATION_ERROR");
      const [row] = await read((sql) => readProducts(sql, { id }));
      if (!row) throw new ApiError("NOT_FOUND");
      const images = await Promise.all(
        row.images.map((image) => imageResponse(image, signImage)),
      );
      return {
        data: {
          ...productCard(row, images[0]?.url ?? null),
          description: row.description,
          attributes: row.attributes,
          images,
        },
      };
    },
  };
}

export function createRuntimeCatalogHandlers(
  config: Omit<Parameters<typeof createCatalogHandlers>[0], "read"> & {
    pool: Parameters<typeof withActorTransaction>[0];
  },
) {
  const { pool, ...catalog } = config;
  return createCatalogHandlers({
    ...catalog,
    read: async (work) => {
      try {
        return await withActorTransaction(pool, guestActor, work);
      } catch (error) {
        if (
          error instanceof DatabaseTransactionError &&
          error.sqlState === "42501"
        ) {
          throw new ApiError("SERVICE_UNAVAILABLE");
        }
        throw error;
      }
    },
  });
}
