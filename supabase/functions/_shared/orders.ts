import type { Actor, createAuthVerifier } from "./auth.ts";
import type { createCatalogCursor } from "./catalog_cursor.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import { createRouter, type HandlerInput } from "./router.ts";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipping"
  | "delivered"
  | "cancelled";

export type SellerTargetOrderStatus = "confirmed" | "shipping" | "delivered";

export type OrderSummary = {
  id: string;
  shop_id: string;
  status: OrderStatus;
  payment_method: "demo_cod" | "demo_paid";
  total_amount: string;
  currency: "VND";
  created_at: string;
};

export type OrderDetail = OrderSummary & {
  items: {
    product_id: string;
    product_name: string;
    unit_price: string;
    quantity: number;
  }[];
  shipping: {
    recipient_name: string;
    recipient_phone: string;
    address_text: string;
  } | null;
};

type OrderSummaryRow = OrderSummary & { sort_value: string };
type Cursor = Awaited<ReturnType<typeof createCatalogCursor>>;

function projectOrderSummary(row: OrderSummaryRow): OrderSummary {
  return {
    id: row.id,
    shop_id: row.shop_id,
    status: row.status,
    payment_method: row.payment_method,
    total_amount: row.total_amount,
    currency: row.currency,
    created_at: row.created_at,
  };
}

function mapSqlError(error: DatabaseTransactionError): ApiError | undefined {
  switch (error.sqlState) {
    case "P0A01":
      return new ApiError("NOT_FOUND");
    case "P0C02":
      return new ApiError("FORBIDDEN");
    case "P0O01":
      return new ApiError("ORDER_STATE_CONFLICT");
    case "P0O02":
      return new ApiError("STOCK_LIMIT_EXCEEDED");
    case "22023":
      return new ApiError("VALIDATION_ERROR");
    case "42501":
    case "42883":
      return new ApiError("SERVICE_UNAVAILABLE");
    default:
      return undefined;
  }
}

export function createOrdersHandlers(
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
    "GET /orders": async ({ actor, query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const status = typeof query.status === "string" ? query.status : null;
      const scope = `orders:buyer:v1:${
        status ?? "all"
      }:created_at-desc,id-desc`;
      const after = await cursor.read(scope, query.cursor);
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ rows: OrderSummaryRow[] }[]>`
            select app.list_buyer_orders(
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
          items: page.map(projectOrderSummary),
          next_cursor,
        },
      };
    },

    "GET /orders/{id}": async ({ actor, id }: HandlerInput) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: OrderDetail }[]>`
            select app.read_buyer_order(${id}::uuid) as data
          `,
      );
      return result;
    },

    "PATCH /orders/{id}/cancel": async ({ actor, id }: HandlerInput) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: { order_id: string; status: OrderStatus } }[]>`
            select app.cancel_buyer_order(${id}::uuid) as data
          `,
      );
      return result;
    },

    "GET /seller/orders": async ({ actor, query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const status = typeof query.status === "string" ? query.status : null;
      const scope = `orders:seller:v1:${
        status ?? "all"
      }:created_at-desc,id-desc`;
      const after = await cursor.read(scope, query.cursor);
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ rows: OrderSummaryRow[] }[]>`
            select app.list_seller_orders(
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
          items: page.map(projectOrderSummary),
          next_cursor,
        },
      };
    },

    "GET /seller/orders/{id}": async ({ actor, id }: HandlerInput) => {
      if (!id) throw new ApiError("VALIDATION_ERROR");
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: OrderDetail }[]>`
            select app.read_seller_order(${id}::uuid) as data
          `,
      );
      return result;
    },

    "PATCH /seller/orders/{id}": async (
      { actor, id, body }: HandlerInput,
    ) => {
      if (!id || !body) throw new ApiError("VALIDATION_ERROR");
      const { status } = body as { status: SellerTargetOrderStatus };
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: { order_id: string; status: OrderStatus } }[]>`
            select app.advance_seller_order(
              ${id}::uuid,
              ${status}::text
            ) as data
          `,
      );
      return result;
    },
  };
}

export function createOrdersRouter(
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
        return false;
      } catch (error) {
        if (error instanceof DatabaseTransactionError) {
          const mapped = mapSqlError(error);
          if (mapped) throw mapped;
        }
        throw error;
      }
    },
    handlers: createOrdersHandlers({ pool, cursor }),
  });
}
