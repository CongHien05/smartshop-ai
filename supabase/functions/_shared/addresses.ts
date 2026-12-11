import type { Actor, createAuthVerifier } from "./auth.ts";
import type { createCatalogCursor } from "./catalog_cursor.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError } from "./http.ts";
import { createRouter, type HandlerInput } from "./router.ts";

export type Address = {
  id: string;
  recipient_name: string;
  recipient_phone: string;
  address_text: string;
};

type AddressRow = Address & { sort_value: string };
type Cursor = Awaited<ReturnType<typeof createCatalogCursor>>;

const addressCursorScope = "addresses:v1:created_at-desc,id-desc";

function projectAddress(row: AddressRow): Address {
  return {
    id: row.id,
    recipient_name: row.recipient_name,
    recipient_phone: row.recipient_phone,
    address_text: row.address_text,
  };
}

export function createAddressHandlers(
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
      switch (error.sqlState) {
        case "P0A01":
          throw new ApiError("NOT_FOUND");
        case "P0C02":
          throw new ApiError("FORBIDDEN");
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

  return {
    "GET /addresses": async ({ actor, query }: HandlerInput) => {
      const limit = query.limit ?? 20;
      const after = await cursor.read(addressCursorScope, query.cursor);
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ rows: AddressRow[] }[]>`
          select app.list_own_addresses(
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
        ? await cursor.issue(addressCursorScope, [last.sort_value, last.id])
        : null;
      return {
        data: {
          items: page.map(projectAddress),
          next_cursor,
        },
      };
    },
    "POST /addresses": async ({ actor, body }: HandlerInput) => {
      const { recipient_name, recipient_phone, address_text } = body as {
        recipient_name: string;
        recipient_phone: string;
        address_text: string;
      };
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: Address }[]>`
          select app.create_address(
            ${recipient_name}::text,
            ${recipient_phone}::text,
            ${address_text}::text
          ) as data
        `,
      );
      return result;
    },
    "PATCH /addresses/{id}": async ({ actor, id, body }: HandlerInput) => {
      if (!id || !body || Object.keys(body).length === 0) {
        throw new ApiError("VALIDATION_ERROR");
      }
      const [result] = await run(
        actor,
        (sql) =>
          sql<{ data: Address }[]>`
          select app.update_address(
            ${id}::uuid,
            ${JSON.stringify(body)}::text::jsonb
          ) as data
        `,
      );
      return result;
    },
  };
}

export function createAddressRouter(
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
    handlers: createAddressHandlers({ pool, cursor }),
  });
}
