import type { CatalogPosition } from "./catalog_cursor.ts";
import type { TransactionQuery } from "./db.ts";

export type CategoryRow = { id: string; name: string; slug: string };
export type ImageRow = { id: string; storage_path: string; position: number };
export type ProductRow = {
  id: string;
  shop_id: string;
  category_id: string;
  name: string;
  price_amount: string;
  in_stock: boolean;
  sort_value: string;
  description: string | null;
  attributes: Record<string, unknown> | null;
  images: ImageRow[];
};

type PageInput = { limit: number; after: CatalogPosition | null };
export type ProductFilters = {
  q: string | null;
  categoryId: string | null;
  minPrice: string | null;
  maxPrice: string | null;
};

export function readCategories(
  sql: TransactionQuery,
  { after, limit }: PageInput,
) {
  return sql<CategoryRow[]>`
    select c.id, c.name, c.slug
    from app.categories c
    where c.is_active
      and (${after?.[1] ?? null}::uuid is null or
           (c.name collate "C", c.id) > (${
    after?.[0] ?? null
  }::text collate "C", ${after?.[1] ?? null}::uuid))
    order by c.name collate "C", c.id
    limit ${limit + 1}
  `;
}

type ProductRead = { id: string; page?: never; filters?: never } | {
  id?: never;
  page: PageInput;
  filters: ProductFilters;
};

// Both routes share this eligibility predicate and fetch images in the same SQL
// snapshot. A product_images row represents an attached, verified asset.
export function readProducts(
  sql: TransactionQuery,
  { id, page, filters }: ProductRead,
) {
  return sql<ProductRow[]>`
    with selected as (
      select p.id, p.shop_id, p.category_id, p.name, p.price_amount::text as price_amount,
             p.stock_quantity > 0 as in_stock, p.created_at,
             case when ${
    id ?? null
  }::uuid is not null then p.description end as description,
             case when ${
    id ?? null
  }::uuid is not null then p.attributes end as attributes
      from app.products p
      join app.shops s on s.id = p.shop_id
      join app.categories c on c.id = p.category_id and c.is_active
      where p.status = 'active' and p.moderation_hidden_at is null
        and exists (select 1 from app.user_roles r where r.user_id = s.owner_id and r.role = 'seller')
        and exists (select 1 from app.product_images i where i.product_id = p.id)
        and (${id ?? null}::uuid is null or p.id = ${id ?? null}::uuid)
        and (${filters?.categoryId ?? null}::uuid is null or p.category_id = ${
    filters?.categoryId ?? null
  }::uuid)
        and (${
    filters?.minPrice ?? null
  }::bigint is null or p.price_amount >= ${filters?.minPrice ?? null}::bigint)
        and (${
    filters?.maxPrice ?? null
  }::bigint is null or p.price_amount <= ${filters?.maxPrice ?? null}::bigint)
        and (${filters?.q ?? null}::text is null or
             strpos(lower(p.name), lower(${filters?.q ?? null}::text)) > 0 or
             strpos(lower(p.description), lower(${
    filters?.q ?? null
  }::text)) > 0)
        -- Bind the timestamp as text to keep its microseconds through the driver.
        and (${page?.after?.[1] ?? null}::uuid is null or
             (p.created_at, p.id) < (${
    page?.after?.[0] ?? null
  }::text::timestamptz, ${page?.after?.[1] ?? null}::uuid))
      order by p.created_at desc, p.id desc
      limit ${page ? page.limit + 1 : 1}
    )
    select p.id, p.shop_id, p.category_id, p.name, p.price_amount, p.in_stock, p.description, p.attributes,
           to_jsonb(p.created_at) #>> '{}' as sort_value,
           (select jsonb_agg(to_jsonb(image) order by image.position) from (
              select i.id, i.storage_path, i.position
              from app.product_images i
              where i.product_id = p.id
              order by i.position
              limit ${id === undefined ? 1 : null}::integer
            ) image) as images
    from selected p
    order by p.created_at desc, p.id desc
  `;
}
