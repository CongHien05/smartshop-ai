import type { Actor, createAuthVerifier } from "./auth.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import { createRouter, type HandlerInput } from "./router.ts";

export type UserRole = "customer" | "seller" | "admin";

export type Profile = {
  id: string;
  display_name: string | null;
  roles: UserRole[];
};

export type SellerApplication = {
  id: string;
  customer_id: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  reviewed_at: string | null;
};

function mapSqlError(error: DatabaseTransactionError): ApiError | undefined {
  switch (error.sqlState) {
    case "P0A01":
      return new ApiError("NOT_FOUND");
    case "P0C02":
      return new ApiError("FORBIDDEN");
    case "P0S01":
      return new ApiError("ALREADY_SELLER");
    case "P0S02":
      return new ApiError("APPLICATION_PENDING");
    case "22023":
      return new ApiError("VALIDATION_ERROR");
    case "42501":
    case "42883":
      return new ApiError("SERVICE_UNAVAILABLE");
    default:
      return undefined;
  }
}

export function createIdentityHandlers(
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
      const mapped = mapSqlError(error);
      if (mapped) throw mapped;
      throw error;
    }
  }

  return {
    "GET /me": async ({ actor }: HandlerInput) => {
      const [result] = await run(
        actor,
        async (sql) => {
          const name = actor.kind === "authenticated"
            ? actor.signupDisplayName ?? ""
            : "";
          await sql`
            select pg_catalog.set_config('app.signup_display_name', ${name}, true)
          `;
          return sql<{ data: Profile }[]>`
            select app.ensure_profile() as data
          `;
        },
      );
      return result;
    },

    "PATCH /me": async ({ actor, body }: HandlerInput) => {
      const { display_name } = body as { display_name: string };
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: Profile }[]>`
          select app.update_profile(${display_name}::text) as data
        `,
      );
      return result;
    },

    "GET /seller-applications": async ({ actor }: HandlerInput) => {
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: { application: SellerApplication | null } }[]>`
            select app.read_own_seller_application() as data
          `,
      );
      return result;
    },

    "POST /seller-applications": async ({ actor }: HandlerInput) => {
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: SellerApplication }[]>`
          select app.submit_seller_application() as data
        `,
      );
      return result;
    },
  };
}

export function createIdentityRouter(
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
        if (error instanceof DatabaseTransactionError) {
          const mapped = mapSqlError(error);
          if (mapped) throw mapped;
        }
        throw error;
      }
    },
    handlers: createIdentityHandlers({ pool }),
  });
}
