import postgres from "postgres";
import type { Claim, Delivery, FinishedState, Outbox } from "./worker.ts";

export type DeliveryTarget = Omit<Delivery, "recipient"> & { buyer_id: string };

export function workerDatabase(value: string, loopback: boolean): URL {
  const url = new URL(value);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !/^app_order_email_worker(?:\.[a-z0-9]{20})?$/.test(url.username) ||
    !url.hostname || !url.password || url.search || url.hash ||
    (url.hostname === "127.0.0.1") !== loopback
  ) throw new Error("Invalid order email worker database configuration.");
  return url;
}

export async function openWorkerPool(
  database: URL,
  loopback: boolean,
): Promise<postgres.Sql> {
  const pool = postgres(database.href, {
    max: 1,
    ssl: loopback ? false : { rejectUnauthorized: true },
    prepare: false,
    fetch_types: false,
    debug: false,
    onnotice: () => {},
  });
  try {
    const [identity] = await pool<{ ok: boolean }[]>`
      select current_user='app_order_email_worker' and session_user=current_user
        and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication)
        and pg_catalog.current_setting('row_security')='on'
        and not exists (select from pg_catalog.pg_auth_members
          where member='app_order_email_worker'::regrole)
        and (${loopback}::boolean or exists (select from pg_catalog.pg_stat_ssl
          where pid=pg_catalog.pg_backend_pid() and ssl))
      as ok from pg_catalog.pg_roles where rolname=current_user
    `;
    if (!identity?.ok) throw new Error("Unsafe order email database role.");
    return pool;
  } catch (error) {
    await pool.end({ timeout: 5 });
    throw error;
  }
}

export async function resolveDeliveryTarget(
  sql: postgres.Sql,
  claim: Claim,
): Promise<DeliveryTarget | null> {
  const [row] = await sql<{ data: DeliveryTarget | null }[]>`
    select app.resolve_order_email(${claim.id}::uuid, ${claim.lease_token}::uuid) as data
  `;
  return row.data;
}

export function createOutbox(
  sql: postgres.Sql,
  resolve: Outbox["resolve"],
  scopedEventId?: string,
): Outbox {
  return {
    resolve,
    async claim(notBefore) {
      if (scopedEventId) {
        return await sql.begin(async (transaction) => {
          // An older deployment silently ignores the scope and sweeps the
          // backlog. Require the scoped implementation before any claim.
          const [version] = await transaction<{ scoped: boolean }[]>`
            select position('app.order_email_claim_id' in
              pg_get_functiondef('app.claim_order_email(timestamptz)'::regprocedure)) > 0 as scoped
          `;
          if (!version?.scoped) {
            throw new Error("Scoped order email claim is unavailable.");
          }
          await transaction`
            select pg_catalog.set_config('app.order_email_claim_id', ${scopedEventId}, true)
          `;
          const [row] = await transaction<{ data: Claim | null }[]>`
            select app.claim_order_email(${notBefore}::text::timestamptz) as data
          `;
          return row.data;
        });
      }
      const [row] = await sql<{ data: Claim | null }[]>`
        select app.claim_order_email(${notBefore}::text::timestamptz) as data
      `;
      return row.data;
    },
    async prepare(claim, provider, fingerprint) {
      const [row] = await sql<{ prepared: boolean }[]>`
        select app.prepare_order_email(${claim.id}::uuid, ${claim.lease_token}::uuid,
          ${provider}::text, ${fingerprint}::text) as prepared
      `;
      return row.prepared;
    },
    async finish(claim, outcome, messageId, retryAfter) {
      const [row] = await sql<{ finished: FinishedState | null }[]>`
        select app.finish_order_email(${claim.id}::uuid, ${claim.lease_token}::uuid,
          ${outcome}::text, ${messageId}::text, ${retryAfter}::integer) as finished
      `;
      return row.finished;
    },
  };
}
