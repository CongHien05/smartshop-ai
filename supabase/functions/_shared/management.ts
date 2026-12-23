import type { Actor } from "./auth.ts";
import type { createCatalogCursor } from "./catalog_cursor.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import type { HandlerInput } from "./router.ts";

export function createManagementHandlers(
  { pool, cursor }: {
    pool: Parameters<typeof withActorTransaction>[0];
    cursor: Awaited<ReturnType<typeof createCatalogCursor>>;
  },
) {
  async function run(
    actor: Actor,
    query: (sql: TransactionQuery) => Promise<{ data: unknown }[]>,
  ) {
    try {
      const [result] = await withActorTransaction(pool, actor, query);
      return { data: result?.data };
    } catch (error) {
      if (!(error instanceof DatabaseTransactionError)) throw error;
      switch (error.sqlState) {
        case "P0C02":
          throw new ApiError("FORBIDDEN");
        case "P0A01":
          throw new ApiError("NOT_FOUND");
        case "22023":
          throw new ApiError("VALIDATION_ERROR");
        case "P0C03":
          throw new ApiError("CATEGORY_ALREADY_EXISTS");
        case "42501":
        case "42883":
          throw new ApiError("SERVICE_UNAVAILABLE");
        default:
          throw error;
      }
    }
  }

  function list(kind: string) {
    return async ({ actor, query }: HandlerInput) => {
      const q = typeof query.q === "string" ? query.q.trim() : "";
      const status = typeof query.status === "string" ? query.status : null;
      const role = typeof query.role === "string" ? query.role : null;
      const limit = query.limit ?? 20;
      const scope = JSON.stringify(["admin-management", kind, q, status, role]);
      const after = await cursor.read(scope, query.cursor);
      type Row = { id: string; created_at: string };
      const { data } = await run(actor, (sql) =>
        sql<{ data: Row[] }[]>`
        select app.list_management(
          ${kind}::text, ${q}::text, ${status}::text, ${role}::text, ${limit}::integer,
          ${after?.[0] ?? null}::text::timestamptz, ${after?.[1] ?? null}::uuid
        ) as data
      `);
      const rows = data as Row[];
      const items = rows.slice(0, limit);
      const last = items.at(-1);
      const next_cursor = last && rows.length > limit
        ? await cursor.issue(scope, [last.created_at, last.id])
        : null;
      return { data: { items, next_cursor } };
    };
  }

  return {
    "POST /admin/categories": ({ actor, body, requestId }: HandlerInput) =>
      run(actor, (sql) =>
        sql<{ data: unknown }[]>`
        select app.create_category(${body?.name as string}::text, ${body
          ?.slug as string}::text, ${requestId}::uuid) as data
      `),
    "GET /admin/dashboard": ({ actor }: HandlerInput) =>
      run(
        actor,
        (sql) => sql<{ data: unknown }[]>`select app.admin_dashboard() as data`,
      ),
    "GET /seller/analytics": ({ actor }: HandlerInput) =>
      run(
        actor,
        (sql) =>
          sql<{ data: unknown }[]>`select app.seller_analytics() as data`,
      ),
    "GET /admin/management/users": list("users"),
    "GET /admin/management/shops": list("shops"),
    "GET /admin/management/applications": list("applications"),
    "GET /admin/management/orders": list("orders"),
    "GET /admin/management/products": list("products"),
    "GET /admin/management/videos": list("videos"),
    "GET /admin/management/reviews": list("reviews"),
    "GET /admin/management/audit": list("audit"),
    "GET /admin/management/orders/{id}": ({ actor, id }: HandlerInput) =>
      run(actor, (sql) =>
        sql<{ data: unknown }[]>`
        select app.read_management_order(${id ?? null}::uuid) as data
      `),
    "PATCH /admin/management/users/{id}/suspension": (
      { actor, id, body, requestId }: HandlerInput,
    ) =>
      run(actor, (sql) =>
        sql<{ data: unknown }[]>`
        select app.set_account_suspension(${id ?? null}::uuid, ${body
          ?.suspended as boolean}::boolean, ${requestId}::uuid) as data
      `),
  };
}
