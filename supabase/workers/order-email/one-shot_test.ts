import { deepEqual, equal, rejects, throws } from "node:assert/strict";
import {
  restrictTestOutbox,
  testDeliveryScope,
  testSender,
} from "./one-shot.ts";
import type { Provider } from "./providers.ts";
import { RecipientConfigurationError } from "./recipient.ts";
import { type Delivery, type Outbox, processOrderEmails } from "./worker.ts";

const inbox = "operator@example.com";
const eventIds = Array.from(
  { length: 6 },
  (_, i) => "91000000-0000-4000-8000-00000000000" + i,
);
const outsider = "92000000-0000-4000-8000-000000000000";
const cutoff = "2026-12-21T00:00:00Z";
const scope = { inbox, eventIds };

function fixture(
  ids: string[],
  recipients: (string | null)[] = [],
  retry = false,
) {
  let claims = 0;
  let lookups = 0;
  const sends: { recipient: string; key: string }[] = [];
  const delivered: Delivery = {
    order_id: outsider,
    status: "pending",
    occurred_at: cutoff,
    template_version: 1,
    recipient: inbox,
  };
  const outbox: Outbox = {
    claim: () => {
      const id = ids[claims++];
      return Promise.resolve(id ? { id, lease_token: outsider } : null);
    },
    resolve: () =>
      Promise.resolve({
        ...delivered,
        recipient: lookups < recipients.length ? recipients[lookups++] : inbox,
      }),
    prepare: () => Promise.resolve(true),
    finish: (_claim, outcome) =>
      Promise.resolve(outcome === "accepted" ? "accepted" : "queued"),
  };
  const provider: Provider = {
    name: "resend",
    send: (message, key) => {
      sends.push({ recipient: message.to, key });
      return Promise.resolve(
        retry ? { outcome: "retry" } : {
          outcome: "accepted",
          messageId: "fixture",
        },
      );
    },
  };
  return {
    sends,
    claims: () => claims,
    run: () =>
      processOrderEmails({
        outbox: restrictTestOutbox(outbox, scope),
        provider,
        notBefore: cutoff,
        from: testSender,
        fingerprint: () => Promise.resolve("fixture"),
      }),
  };
}

Deno.test("temporary sender requires explicit one-shot, a single inbox and six distinct event IDs", () => {
  const values: Record<string, string> = {
    ORDER_EMAIL_TEST_ONE_SHOT: "true",
    ORDER_EMAIL_TEST_INBOX: inbox,
    ORDER_EMAIL_TEST_EVENT_IDS: eventIds.join(","),
  };
  equal(
    testDeliveryScope("orders@example.com", "resend", () => {
      throw new Error("Non-test senders must not read test environment.");
    }),
    null,
  );
  throws(
    () => testDeliveryScope(testSender, "resend", () => undefined),
    RecipientConfigurationError,
  );
  deepEqual(
    testDeliveryScope(testSender, "resend", (key) => values[key]),
    scope,
  );
  values.ORDER_EMAIL_TEST_EVENT_IDS = Array(6).fill(eventIds[0]).join(",");
  throws(
    () => testDeliveryScope(testSender, "resend", (key) => values[key]),
    RecipientConfigurationError,
  );
  values.ORDER_EMAIL_TEST_EVENT_COUNT = "1";
  values.ORDER_EMAIL_TEST_EVENT_IDS = eventIds[0];
  deepEqual(testDeliveryScope(testSender, "resend", (key) => values[key]), {
    inbox,
    eventIds: [eventIds[0]],
  });
  values.ORDER_EMAIL_TEST_EVENT_IDS = eventIds.join(",");
  throws(
    () => testDeliveryScope(testSender, "resend", (key) => values[key]),
    RecipientConfigurationError,
  );
});

Deno.test("one-shot sends only the six approved events with the normal idempotency key", async () => {
  const state = fixture([...eventIds, outsider]);
  await state.run();
  equal(state.claims(), 6);
  deepEqual(
    state.sends,
    eventIds.map((id) => ({ recipient: inbox, key: "smartshop-order/" + id })),
  );
});

Deno.test("one-shot stops before sending for an unapproved claim or a changed verified recipient", async () => {
  const wrongEvent = fixture([outsider]);
  await rejects(wrongEvent.run(), RecipientConfigurationError);
  equal(wrongEvent.sends.length, 0);
  const changedRecipient = fixture(eventIds, [inbox, "other@example.com"]);
  await rejects(changedRecipient.run(), RecipientConfigurationError);
  equal(changedRecipient.sends.length, 0);
});

Deno.test("one-shot stops after one provider retry response without attempting other messages", async () => {
  const state = fixture(eventIds, [], true);
  await rejects(state.run(), RecipientConfigurationError);
  equal(state.claims(), 1);
  equal(state.sends.length, 1);
});
