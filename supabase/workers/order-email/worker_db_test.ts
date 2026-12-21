import { deepEqual, equal, ok } from "node:assert/strict";
import postgres from "postgres";
import { createOutbox, resolveDeliveryTarget } from "./db.ts";
import { createRecipientResolver } from "./resolver.ts";
import { RecipientRetry } from "./recipient.ts";
import type { Provider } from "./providers.ts";
import {
  createFingerprint,
  type Outbox,
  processOrderEmails,
} from "./worker.ts";

const runtimeVar = "SMARTSHOP_EMAIL_WORKER_TEST_URL";
const observerVar = "SMARTSHOP_EMAIL_OBSERVER_TEST_URL";
const hasDatabase = [runtimeVar, observerVar].every((variable) =>
  Deno.permissions.querySync({ name: "env", variable }).state === "granted" &&
  Deno.env.get(variable)
);

function connect(variable: string) {
  const url = new URL(Deno.env.get(variable)!);
  equal(url.hostname, "127.0.0.1");
  equal(url.pathname, "/smartshop_email_test");
  return postgres(url.href, {
    max: 1,
    ssl: false,
    fetch_types: false,
    prepare: false,
  });
}

Deno.test({
  name:
    "PostgreSQL competing claims, lost acknowledgement, expiry and Auth verification",
  ignore: !hasDatabase,
  fn: async () => {
    const observer = connect(observerVar);
    const first = connect(runtimeVar);
    const second = connect(runtimeVar);
    try {
      const [baseline] =
        await observer`select count(*)::integer as count from app.order_email_outbox`;
      equal(baseline.count, 0, "Disposable database required");
      const buyerId = "10000000-0000-4000-8000-000000000001";
      const shopId = "20000000-0000-4000-8000-000000000001";
      const [{ cutoff }] = await observer<{ cutoff: string }[]>`
        select (clock_timestamp()-interval '10 seconds')::text as cutoff
      `;
      let pendingEmailChange = false;
      let authUnavailable = false;

      const insertOrder = async (historical = false) => {
        const key = crypto.randomUUID();
        const [req] = await observer`
          insert into app.checkout_requests(customer_id,idempotency_key,hash_version,request_hash,status,finished_at,replay_until)
          values (${buyerId}::uuid,${key}::uuid,1,decode(repeat('11',32),'hex'),'succeeded',now(),now()+interval '24 hours')
          returning id
        `;
        const [order] = await observer<{ id: string }[]>`
          insert into app.orders(buyer_id,shop_id,checkout_request_id,payment_method,total_amount,
            shipping_name,shipping_phone,shipping_address,created_at)
          values (${buyerId}::uuid,${shopId}::uuid,${req.id}::uuid,'demo_cod',10,'Fixture','+84909090000','Local',
            CASE WHEN ${historical}::boolean THEN now()-interval '1 hour' ELSE clock_timestamp() END)
          returning id
        `;
        return order.id;
      };

      const historical = await insertOrder(true);
      await observer`update app.orders set status='confirmed' where id=${historical}::uuid`;
      const order = await insertOrder();
      const mockAuth = (id: string) => {
        equal(id, buyerId);
        if (authUnavailable) return Promise.reject(new RecipientRetry());
        return Promise.resolve({
          id,
          email: "verified@example.test",
          email_confirmed_at: "2026-01-01T00:00:00Z",
          new_email: pendingEmailChange ? "new@example.test" : "",
        });
      };
      const a = createOutbox(
        first,
        createRecipientResolver(
          (claim) => resolveDeliveryTarget(first, claim),
          mockAuth,
        ),
      );
      const b = createOutbox(
        second,
        createRecipientResolver(
          (claim) => resolveDeliveryTarget(second, claim),
          mockAuth,
        ),
      );
      const fingerprint = await createFingerprint("ab".repeat(32));
      let crashAfterSend = true;
      const accepted = new Set<string>();
      const attempts: string[] = [];
      const provider: Provider = {
        name: "fake",
        send(message, key) {
          equal(message.to, "verified@example.test");
          attempts.push(key);
          accepted.add(key);
          return Promise.resolve({
            outcome: "accepted",
            messageId: "fixture-receipt",
          });
        },
      };
      const crashOutbox: Outbox = {
        ...a,
        finish: (...args) => {
          if (crashAfterSend) {
            return Promise.reject(
              new Error("simulated outage after provider acceptance"),
            );
          }
          return a.finish(...args);
        },
      };
      const run = (outbox: Outbox) =>
        processOrderEmails({
          outbox,
          provider,
          fingerprint,
          notBefore: new Date(cutoff).toISOString(),
          from: "sender@example.test",
        });
      const race = await Promise.allSettled([
        run(crashOutbox),
        run({ ...b, finish: crashOutbox.finish }),
      ]);
      equal(race.filter(({ status }) => status === "rejected").length, 1);
      equal(accepted.size, 1);
      equal(attempts.length, 1);
      const [old] = await observer`
        select count(*)::int as count from app.order_email_outbox where order_id=${historical}::uuid
          and delivery_state='skipped' and result_code='pre_enable'
      `;
      equal(old.count, 2);
      const [leased] =
        await observer`select id,lease_token from app.order_email_outbox where order_id=${order}::uuid`;
      await observer`update app.order_email_outbox set lease_expires_at=now()-interval '1 second' where id=${leased.id}::uuid`;
      crashAfterSend = false;
      await Promise.all([run(a), run(b)]);
      deepEqual(attempts, [
        `smartshop-order/${leased.id}`,
        `smartshop-order/${leased.id}`,
      ]);
      equal(accepted.size, 1);
      equal(
        await a.finish(
          { id: leased.id, lease_token: leased.lease_token },
          "accepted",
          "late-receipt",
          0,
        ),
        null,
      );
      const [recorded] =
        await observer`select delivery_state,attempt_count,provider_message_id from app.order_email_outbox where id=${leased.id}::uuid`;
      deepEqual({ ...recorded }, {
        delivery_state: "accepted",
        attempt_count: 2,
        provider_message_id: "fixture-receipt",
      });

      const expiredOrder = await insertOrder();
      await observer`
        update app.order_email_outbox set first_send_at=now()-interval '12 hours 1 second',
          delivery_uncertain=true, provider_binding='fake',payload_fingerprint=repeat('a',64)
        where order_id=${expiredOrder}::uuid
      `;
      await run(a);
      const [expired] =
        await observer`select delivery_state,result_code from app.order_email_outbox where order_id=${expiredOrder}::uuid`;
      deepEqual({ ...expired }, {
        delivery_state: "unknown",
        result_code: "retry_exhausted",
      });
      equal(attempts.length, 2);

      const retryOrder = await insertOrder();
      await observer`update app.order_email_outbox set attempt_count=5 where order_id=${retryOrder}::uuid`;
      const claim = await b.claim(new Date(cutoff).toISOString());
      ok(claim);
      ok(await b.prepare(claim, "fake", "c".repeat(64)));
      equal(await b.finish(claim, "retry", null, 120), "failed");
      const [exhausted] =
        await observer`select delivery_state,attempt_count,result_code from app.order_email_outbox where order_id=${retryOrder}::uuid`;
      deepEqual({ ...exhausted }, {
        delivery_state: "failed",
        attempt_count: 6,
        result_code: "retry_exhausted",
      });

      pendingEmailChange = true;
      authUnavailable = true;
      const authFailure = await insertOrder();
      await run(a);
      const [queued] =
        await observer`select delivery_state,first_send_at,attempt_count
        from app.order_email_outbox where order_id=${authFailure}::uuid`;
      deepEqual({ ...queued }, {
        delivery_state: "queued",
        first_send_at: null,
        attempt_count: 1,
      });
      authUnavailable = false;
      const pendingChange = await insertOrder();
      await run(a);
      const [skipped] =
        await observer`select delivery_state from app.order_email_outbox where order_id=${pendingChange}::uuid`;
      equal(skipped.delivery_state, "skipped");
      equal(attempts.length, 2);
    } finally {
      await Promise.all([observer.end(), first.end(), second.end()]);
    }
  },
});
