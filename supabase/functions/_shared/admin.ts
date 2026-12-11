import type { Actor, createAuthVerifier } from "./auth.ts";
import type { createCatalogCursor } from "./catalog_cursor.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import type { SellerApplication, UserRole } from "./identity.ts";
import type { OrderSummary } from "./orders.ts";
import { createRouter, type HandlerInput } from "./router.ts";

export type AdminUserSummary = {
  id: string;
  display_name: string | null;
  roles: UserRole[];
  created_at: string;
};

type SellerAppRow = SellerApplication & { sort_value: string };
type AdminUserRow = AdminUserSummary & { sort_value: string };
type OrderSummaryRow = OrderSummary & { sort_value: string };
type Cursor = Awaited<ReturnType<typeof createCatalogCursor>>;

function mapSqlError(error: DatabaseTransactionError): ApiError | undefined {
  switch (error.sqlState) {
    case "P0A01":
      return new ApiError("NOT_FOUND");
    case "P0A02":
      return new ApiError("APPLICATION_STATE_CONFLICT");
    case "P0C02":
      return new ApiError("FORBIDDEN");
    case "22023":
      return new ApiError("VALIDATION_ERROR");
    case "42501":
    case "42883":
      return new ApiError("SERVICE_UNAVAILABLE");
    default:
      return undefined;
  }
}

export function createAdminHandlers(
  { pool, cursor }: {
    pool: Parameters<typeof withActorTransaction>[0];
    cursor: Cursor;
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

  return {
    "GET /admin/seller-applications": async (
      { actor, query }: HandlerInput,
    ) => {
      const limit = query.limit ?? 20;
      const status = typeof query.status === "string" ? query.status : null;
      const scope = `admin:seller-apps:v1:${
        status ?? "all"
      }:created_at-asc,id-asc`;
      const after = await cursor.read(scope, query.cursor);
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ rows: SellerAppRow[] }[]>`
          select app.list_admin_seller_applications(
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
      return {
        data: {
          items: page.map((
            { id, customer_id, status, created_at, reviewed_at },
          ) => ({
            id,
            customer_id,
            status,
            created_at,
            reviewed_at,
          })),
          next_cursor,
        },
      };
    },

    "PATCH /admin/seller-applications/{id}": async (
      { actor, id, body, requestId }: HandlerInput,
    ) => {
      if (!id || !body) throw new ApiError("VALIDATION_ERROR");
      const { decision } = body as { decision: "approved" | "rejected" };
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: SellerApplication }[]>`
          select app.review_seller_application(
            ${id}::uuid,
            ${decision}::text,
            ${requestId}::uuid
          ) as data
        `,
      );
      return result;
    },

    "GET /admin/users": async ({ actor, query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const scope = "admin:users:v1:created_at-desc,id-desc";
      const after = await cursor.read(scope, query.cursor);
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ rows: AdminUserRow[] }[]>`
          select app.list_admin_users(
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
      return {
        data: {
          items: page.map(({ id, display_name, roles, created_at }) => ({
            id,
            display_name,
            roles,
            created_at,
          })),
          next_cursor,
        },
      };
    },

    "PATCH /admin/content/{id}/visibility": async (
      { actor, id, body, requestId }: HandlerInput,
    ) => {
      if (!id || !body) throw new ApiError("VALIDATION_ERROR");
      const { resource_type } = body as {
        resource_type: "product" | "video";
        visible: false;
      };
      const [result] = await run(
        actor,
        (sql) =>
          sql<{
            data: {
              id: string;
              resource_type: "product" | "video";
              visible: false;
            };
          }[]>`
          select app.hide_content(
            ${resource_type}::text,
            ${id}::uuid,
            ${requestId}::uuid
          ) as data
        `,
      );
      return result;
    },

    "GET /admin/orders": async ({ actor, query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const status = typeof query.status === "string" ? query.status : null;
      const shopId = typeof query.shop_id === "string"
        ? query.shop_id.toLowerCase()
        : null;
      const scope = JSON.stringify([
        "admin:orders:v1:created_at-desc,id-desc",
        { status, shopId },
      ]);
      const after = await cursor.read(scope, query.cursor);
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ rows: OrderSummaryRow[] }[]>`
          select app.list_admin_orders(
            ${status}::text,
            ${shopId}::uuid,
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
      return {
        data: {
          items: page.map(
            ({
              id,
              shop_id,
              status,
              payment_method,
              total_amount,
              currency,
              created_at,
            }) => ({
              id,
              shop_id,
              status,
              payment_method,
              total_amount,
              currency,
              created_at,
            }),
          ),
          next_cursor,
        },
      };
    },
  };
}

export function createAdminRouter(
  { pool, authenticate, cursor, allowedOrigins, maxBodyBytes, basePath }: {
    pool: Parameters<typeof withActorTransaction>[0];
    authenticate: ReturnType<typeof createAuthVerifier>;
    cursor: Cursor;
    allowedOrigins: readonly string[];
    maxBodyBytes: number;
    basePath?: string;
  },
) {
  return createRouter({
    surface: "private",
    authenticate,
    allowedOrigins,
    maxBodyBytes,
    basePath,
    authorize: async (actor, access) => {
      if (access !== "A") return false;
      try {
        const [result] = await withActorTransaction(
          pool,
          actor,
          (sql) =>
            sql<{ allowed: boolean }[]>`
            select app.admin_has_access() as allowed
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
    handlers: createAdminHandlers({ pool, cursor }),
  });
}
