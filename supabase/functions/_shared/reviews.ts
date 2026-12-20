import type { Actor } from "./auth.ts";
import type { createCatalogCursor } from "./catalog_cursor.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import type { HandlerInput } from "./router.ts";

type Dependencies = {
  pool: Parameters<typeof withActorTransaction>[0];
  cursor: Awaited<ReturnType<typeof createCatalogCursor>>;
};
type Review = { id: string; stars: number; body: string; created_at: string };
type AdminReview = Review & { product_id: string; hidden_at: string | null };
type PublicPage = {
  items: Review[];
  summary: { count: number; average_rating: number | null };
};

async function run<T>(
  pool: Dependencies["pool"],
  actor: Actor,
  query: (sql: TransactionQuery) => Promise<T>,
): Promise<T> {
  try {
    return await withActorTransaction(pool, actor, query);
  } catch (error) {
    if (!(error instanceof DatabaseTransactionError)) throw error;
    switch (error.sqlState) {
      case "P0R01":
        throw new ApiError("NOT_FOUND");
      case "P0R02":
        throw new ApiError("FORBIDDEN");
      case "P0R03":
        throw new ApiError("REVIEW_NOT_ELIGIBLE");
      case "P0R04":
        throw new ApiError("REVIEW_ALREADY_EXISTS");
      case "22023":
        throw new ApiError("VALIDATION_ERROR");
      case "42501":
      case "42883":
        throw new ApiError("SERVICE_UNAVAILABLE");
      default:
        throw error;
    }
  }
}

function publicReview({ id, stars, body, created_at }: Review): Review {
  return { id, stars, body, created_at };
}

async function page<T extends Review>(
  cursor: Dependencies["cursor"],
  scope: string,
  rows: T[],
  limit: number,
) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  const next_cursor = last && rows.length > limit
    ? await cursor.issue(scope, [last.created_at, last.id])
    : null;
  return { items, next_cursor };
}

export function createPublicReviewHandlers({ pool, cursor }: Dependencies) {
  return {
    "GET /products/{id}/reviews": async (
      { actor, id, query }: HandlerInput,
    ) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      const limit = query.limit ?? 20;
      const scope = `reviews:v1:product:${id}`;
      const after = await cursor.read(scope, query.cursor);
      const [result] = await run(
        pool,
        actor,
        (sql) =>
          sql<{ data: PublicPage }[]>`
          select app.list_product_reviews(${id}::uuid, ${limit + 1}::integer,
            ${after?.[0] ?? null}::text::timestamptz, ${
            after?.[1] ?? null
          }::uuid) as data
        `,
      );
      const data = await page(cursor, scope, result.data.items, limit);
      const { count, average_rating } = result.data.summary;
      return {
        data: {
          ...data,
          items: data.items.map(publicReview),
          summary: { count, average_rating },
        },
      };
    },
  };
}

export function createPrivateReviewHandlers({ pool, cursor }: Dependencies) {
  return {
    "POST /products/{id}/reviews": async (
      { actor, id, body }: HandlerInput,
    ) => {
      if (!id || !body) throw new ApiError("VALIDATION_ERROR");
      const [result] = await run(pool, actor, (sql) =>
        sql<{ data: Review }[]>`
          select app.create_product_review(${id}::uuid, ${body
          .order_id as string}::uuid,
            ${body.stars as number}::integer, ${body
          .body as string}::text) as data
        `);
      return { data: publicReview(result.data) };
    },
    "GET /admin/reviews": async ({ actor, query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const visibility = String(query.visibility ?? "visible");
      const scope = `reviews:v1:admin:${visibility}`;
      const after = await cursor.read(scope, query.cursor);
      const [result] = await run(
        pool,
        actor,
        (sql) =>
          sql<{ data: AdminReview[] }[]>`
          select app.list_admin_product_reviews(${visibility}::text, ${
            limit + 1
          }::integer,
            ${after?.[0] ?? null}::text::timestamptz, ${
            after?.[1] ?? null
          }::uuid) as data
        `,
      );
      const data = await page(cursor, scope, result.data, limit);
      return {
        data: {
          ...data,
          items: data.items.map((review) => ({
            ...publicReview(review),
            product_id: review.product_id,
            hidden_at: review.hidden_at,
          })),
        },
      };
    },
    "PATCH /admin/reviews/{id}/visibility": async (
      { actor, id, requestId }: HandlerInput,
    ) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      const [result] = await run(
        pool,
        actor,
        (sql) =>
          sql<{ data: { id: string; hidden_at: string } }[]>`
          select app.hide_product_review(${id}::uuid, ${requestId}::uuid) as data
        `,
      );
      return { data: result.data };
    },
  };
}
