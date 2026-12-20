import { guestActor } from "./auth.ts";
import {
  type CatalogPosition,
  type createCatalogCursor,
} from "./catalog_cursor.ts";
import type { CategoryRow, ProductFilters } from "./catalog_repository.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import type { HandlerInput } from "./router.ts";

type Image = { id: string; position: number };
export type CardRow = {
  id: string;
  shop_id: string;
  category_id: string;
  name: string;
  price_amount: string;
  in_stock: boolean;
};
type DetailRow = CardRow & {
  description: string | null;
  attributes: Record<string, unknown>;
  images: Image[];
};

export function card(row: CardRow, thumbnailUrl: string | null) {
  return {
    id: row.id,
    shop_id: row.shop_id,
    category_id: row.category_id,
    name: row.name,
    price_amount: row.price_amount,
    in_stock: row.in_stock,
    thumbnail_url: thumbnailUrl,
  };
}

function listProducts(
  sql: TransactionQuery,
  filters: ProductFilters,
  after: CatalogPosition | null,
  limit: number,
) {
  return sql<(CardRow & { sort_value: string; image_id: string })[]>`
    select p.id, p.shop_id, p.category_id, p.name, p.price_amount::text, p.in_stock,
           to_jsonb(p.created_at) #>> '{}' as sort_value,
           p.images->0->>'id' as image_id
    from app.public_catalog_products p
    where (${filters.categoryId}::uuid is null or p.category_id = ${filters.categoryId}::uuid)
      and (${filters.minPrice}::bigint is null or p.price_amount >= ${filters.minPrice}::bigint)
      and (${filters.maxPrice}::bigint is null or p.price_amount <= ${filters.maxPrice}::bigint)
      and (${filters.q}::text is null or strpos(lower(p.name), lower(${filters.q}::text)) > 0
           or strpos(lower(p.description), lower(${filters.q}::text)) > 0)
      and (${after?.[1] ?? null}::uuid is null or
           (p.created_at, p.id) < (${after?.[0] ?? null}::text::timestamptz, ${
    after?.[1] ?? null
  }::uuid))
    order by p.created_at desc, p.id desc
    limit ${limit + 1}
  `;
}

export function createPublicCatalogHandlers({ pool, cursor, signImage }: {
  pool: Parameters<typeof withActorTransaction>[0];
  cursor: Awaited<ReturnType<typeof createCatalogCursor>>;
  // A separately authorized signer must confirm current visibility and the
  // attachment before resolving an image ID to a private object at signing time.
  signImage?: (productId: string, imageId: string) => Promise<string>;
}) {
  const read = async <T>(work: (sql: TransactionQuery) => Promise<T>) => {
    try {
      return await withActorTransaction(pool, guestActor, work);
    } catch (error) {
      if (
        error instanceof DatabaseTransactionError &&
        (error.sqlState === "42501" || error.sqlState === "42P01")
      ) {
        throw new ApiError("SERVICE_UNAVAILABLE");
      }
      throw error;
    }
  };

  async function imageUrl(productId: string, imageId: string) {
    if (!signImage) throw new ApiError("MEDIA_UNAVAILABLE");
    try {
      const url = new URL(await signImage(productId, imageId));
      if (url.protocol !== "https:" || url.username || url.password) {
        throw new Error();
      }
      return url.href;
    } catch {
      throw new ApiError("MEDIA_UNAVAILABLE");
    }
  }

  return {
    "GET /shops/{id}": async ({ id, query }: HandlerInput) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      const limit = query.limit ?? 20;
      const scope = JSON.stringify([
        "shop-products:v1:created_at-desc,id-desc",
        id,
      ]);
      const after = await cursor.read(scope, query.cursor);
      const result = await read(async (sql) => {
        const [shopRow] = await sql<{ id: string; name: string }[]>`
          select s.id, s.name
          from app.public_catalog_shops s
          where s.id = ${id}::uuid
        `;
        if (!shopRow) return null;
        const productRows = await sql<
          (CardRow & { sort_value: string; image_id: string })[]
        >`
          select p.id, p.shop_id, p.category_id, p.name, p.price_amount::text, p.in_stock,
                 to_jsonb(p.created_at) #>> '{}' as sort_value,
                 p.images->0->>'id' as image_id
          from app.public_catalog_products p
          where p.shop_id = ${id}::uuid
            and (${after?.[1] ?? null}::uuid is null or
                 (p.created_at, p.id) < (${
          after?.[0] ?? null
        }::text::timestamptz, ${after?.[1] ?? null}::uuid))
          order by p.created_at desc, p.id desc
          limit ${limit + 1}
        `;
        return { shop: shopRow, rows: productRows };
      });
      if (!result) throw new ApiError("NOT_FOUND");
      const { shop, rows } = result;
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const next_cursor = last && rows.length > limit
        ? await cursor.issue(scope, [last.sort_value, last.id])
        : null;
      const items = await Promise.all(
        page.map(async (row) =>
          card(row, signImage ? await imageUrl(row.id, row.image_id) : null)
        ),
      );
      return {
        data: {
          shop,
          products: { items, next_cursor },
        },
      };
    },
    "GET /categories": async ({ query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const scope = "categories:v1:name-c-asc,id-asc";
      const after = await cursor.read(scope, query.cursor);
      const rows = await read((sql) =>
        sql<CategoryRow[]>`
        select c.id, c.name, c.slug from app.categories c
        where (${after?.[1] ?? null}::uuid is null or
               (c.name collate "C", c.id) > (${
          after?.[0] ?? null
        }::text collate "C", ${after?.[1] ?? null}::uuid))
        order by c.name collate "C", c.id
        limit ${limit + 1}
      `
      );
      const items = rows.slice(0, limit);
      const last = items.at(-1);
      const next_cursor = last && rows.length > limit
        ? await cursor.issue(scope, [last.name, last.id])
        : null;
      return { data: { items, next_cursor } };
    },
    "GET /products": async ({ query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const filters = {
        q: (query.q as string | undefined)?.trim() || null,
        categoryId: (query.category_id as string | undefined)?.toLowerCase() ??
          null,
        minPrice:
          (query.min_price as string | undefined)?.replace(/^0+(?=\d)/, "") ??
            null,
        maxPrice:
          (query.max_price as string | undefined)?.replace(/^0+(?=\d)/, "") ??
            null,
      };
      if (filters.q?.includes("\0")) throw new ApiError("VALIDATION_ERROR");
      const scope = JSON.stringify([
        "products:v1:created_at-desc,id-desc",
        filters,
      ]);
      const after = await cursor.read(scope, query.cursor);
      const rows = await read((sql) =>
        listProducts(sql, filters, after, limit)
      );
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const next_cursor = last && rows.length > limit
        ? await cursor.issue(scope, [last.sort_value, last.id])
        : null;
      const items = await Promise.all(
        page.map(async (row) =>
          card(row, signImage ? await imageUrl(row.id, row.image_id) : null)
        ),
      );
      return { data: { items, next_cursor } };
    },
    "GET /products/{id}": async ({ id }: HandlerInput) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      const [row] = await read((sql) =>
        sql<DetailRow[]>`
        select p.id, p.shop_id, p.category_id, p.name, p.price_amount::text, p.in_stock,
               p.description, p.attributes, p.images
        from app.public_catalog_products p where p.id = ${id}::uuid
      `
      );
      if (!row) throw new ApiError("NOT_FOUND");
      const images = await Promise.all(
        row.images.map(async ({ id, position }) => ({
          id,
          position,
          url: await imageUrl(row.id, id),
        })),
      );
      return {
        data: {
          ...card(row, images[0].url),
          description: row.description,
          attributes: row.attributes,
          images,
        },
      };
    },
  };
}
