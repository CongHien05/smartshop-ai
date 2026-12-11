import type { Actor, createAuthVerifier } from "./auth.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import { createRouter, type HandlerInput } from "./router.ts";

type Cart = {
  items: {
    id: string;
    product_id: string;
    shop_id: string;
    quantity: number;
    availability: "available" | "out_of_stock" | "unavailable";
    product: {
      id: string;
      shop_id: string;
      category_id: string;
      name: string;
      price_amount: string;
      thumbnail_url: string | null;
      in_stock: boolean;
    } | null;
  }[];
};

export function createCartHandlers(
  { pool }: { pool: Parameters<typeof withActorTransaction>[0] },
) {
  async function run<T>(
    actor: Actor,
    query: (sql: TransactionQuery) => Promise<T>,
  ) {
    try {
      return await withActorTransaction(pool, actor, query);
    } catch (error) {
      if (!(error instanceof DatabaseTransactionError)) throw error;
      switch (error.sqlState) {
        case "P0C01":
          throw new ApiError("PRODUCT_UNAVAILABLE");
        case "P0C02":
          throw new ApiError("FORBIDDEN");
        case "42501":
        case "42883":
          throw new ApiError("SERVICE_UNAVAILABLE");
        default:
          throw error;
      }
    }
  }

  return {
    "GET /cart": async ({ actor }: HandlerInput) => {
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: Cart }[]>`
          select app.read_own_cart() as data
        `,
      );
      return result;
    },
    "PUT /cart": async ({ actor, body }: HandlerInput) => {
      // The shared router accepts only product_id (UUID) and quantity (int32 >= 0).
      const { product_id, quantity } = body as {
        product_id: string;
        quantity: number;
      };
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: Cart }[]>`
          select app.set_cart_quantity(${product_id}::uuid, ${quantity}::integer) as data
        `,
      );
      return result;
    },
  };
}

export function createCartRouter(
  { pool, authenticate, allowedOrigins, maxBodyBytes, basePath }: {
    pool: Parameters<typeof withActorTransaction>[0];
    authenticate: ReturnType<typeof createAuthVerifier>;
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
      if (access !== "C") return false;
      try {
        const [result] = await withActorTransaction(
          pool,
          actor,
          (sql) =>
            sql<{ allowed: boolean }[]>`
          select app.cart_has_buyer_access() as allowed
        `,
        );
        return result?.allowed === true;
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
    handlers: createCartHandlers({ pool }),
  });
}
