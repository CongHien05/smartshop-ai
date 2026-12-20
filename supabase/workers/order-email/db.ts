import type postgres from "postgres";
import type { Claim, Delivery, FinishedState, Outbox } from "./worker.ts";

export function createOutbox(sql: postgres.Sql): Outbox {
  return {
    async claim(notBefore) {
      const [row] = await sql<{ data: Claim | null }[]>`
        select app.claim_order_email(${notBefore}::text::timestamptz) as data
      `;
      return row.data;
    },
    async resolve(claim) {
      const [row] = await sql<{ data: Delivery | null }[]>`
        select app.resolve_order_email(${claim.id}::uuid, ${claim.lease_token}::uuid) as data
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
