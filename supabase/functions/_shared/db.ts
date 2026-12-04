import postgres from "postgres";
import { type Actor, assertTrustedActor } from "./auth.ts";

export class DatabaseTransactionError extends Error {
  constructor(readonly sqlState?: string) {
    super("Database transaction failed.");
    this.name = "DatabaseTransactionError";
  }
}

export type TransactionQuery = <Rows extends readonly object[]>(
  statement: TemplateStringsArray,
  ...parameters: readonly postgres.SerializableParameter[]
) => Promise<Rows>;

export function createRuntimePool(databaseUrl: string): postgres.Sql {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error("Invalid runtime database configuration.");
  }
  // Pooler usernames are app_runtime.<project_ref>. Connection flags are set
  // here so a DSN cannot disable TLS or override the pool configuration.
  if (
    (url.protocol !== "postgres:" && url.protocol !== "postgresql:") ||
    !/^app_runtime(?:\.[a-z0-9]{20})?$/.test(url.username) ||
    !url.hostname || !url.password || url.search || url.hash
  ) {
    throw new Error("Invalid runtime database configuration.");
  }

  // Postgres.js 3.4 supports max_pipeline at runtime without declaring its type.
  const options = {
    max: 1,
    max_pipeline: 1,
    prepare: false,
    ssl: { rejectUnauthorized: true },
    debug: false,
    onnotice: () => {},
  };
  return postgres(databaseUrl, options);
}

// Only server-owned SQL belongs in this callback. A client must never supply
// SQL text, a pool, or the actor passed to this helper.
export async function withActorTransaction<T>(
  pool: postgres.Sql,
  actor: Actor,
  work: (query: TransactionQuery) => Promise<T>,
): Promise<T> {
  assertTrustedActor(actor);

  let active = true;
  try {
    return await pool.begin(async (sql) => {
      const [session] = await sql<{ safe: boolean }[]>`
        select (
          current_user = 'app_runtime' and session_user = 'app_runtime'
          and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication)
          and not pg_catalog.pg_has_role(current_user, 'app_owner', 'MEMBER')
          and not pg_catalog.pg_has_role(current_user, 'app_writer', 'MEMBER')
          and pg_catalog.current_setting('row_security') = 'on'
          and nullif(pg_catalog.current_setting('app.actor_id', true), '') is null
          and nullif(pg_catalog.current_setting('app.actor_kind', true), '') is null
        ) as safe
        from pg_catalog.pg_roles where rolname = current_user
      `;
      if (!session?.safe) throw new DatabaseTransactionError();

      // The local settings revert when this very transaction commits or rolls back.
      await sql`
        select pg_catalog.set_config('app.actor_id', ${actor.id}, true),
               pg_catalog.set_config('app.actor_kind', ${actor.kind}, true)
      `;
      const query: TransactionQuery = async <Rows extends readonly object[]>(
        statement: TemplateStringsArray,
        ...parameters: readonly postgres.SerializableParameter[]
      ) => {
        if (!active || !Array.isArray(statement.raw)) {
          throw new DatabaseTransactionError();
        }
        return await sql<Rows>(statement, ...parameters);
      };
      try {
        // Keep a single result shape even when T is an array of database rows.
        return { result: await work(query) };
      } finally {
        active = false;
      }
    }).then(({ result }) => result);
  } catch (error) {
    // Preserve SQLSTATE for server-side handling without query text or values.
    throw new DatabaseTransactionError(
      error instanceof postgres.PostgresError ? error.code : undefined,
    );
  } finally {
    // A dropped connection can end begin() before the work callback returns.
    active = false;
  }
}
