import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import {
  createResendProvider,
  type EmailMessage,
  type Provider,
} from "./providers.ts";
import { enabledConfig, runOrderEmailJob } from "./main.ts";
import {
  type Claim,
  createFingerprint,
  type FinishOutcome,
  type Outbox,
  processOrderEmails,
} from "./worker.ts";

const id = "93000000-0000-4000-8000-000000000001";
const order = "94000000-0000-4000-8000-000000000001";
const cutoff = "2026-12-21T00:00:00Z";
const fingerprint = await createFingerprint("ab".repeat(32));

function fixture() {
  let available = true;
  let lease = 0;
  let binding: string | undefined;
  let recipient: string | null = "customer@example.test";
  let failAck = false;
  const finishes: {
    outcome: FinishOutcome;
    messageId: string | null;
    after: number;
  }[] = [];
  const outbox: Outbox = {
    claim: () => {
      if (!available) return Promise.resolve(null);
      available = false;
      return Promise.resolve({ id, lease_token: String(++lease) });
    },
    resolve: () =>
      Promise.resolve({
        order_id: order,
        status: "delivered",
        occurred_at: cutoff,
        template_version: 1,
        recipient,
      }),
    prepare: (_claim, provider, payload) => {
      const key = provider + ":" + payload;
      binding ??= key;
      return Promise.resolve(binding === key);
    },
    finish: (_claim, outcome, messageId, after) => {
      if (failAck) {
        return Promise.reject(
          new Error("simulated worker crash after acceptance"),
        );
      }
      finishes.push({ outcome, messageId, after });
      return Promise.resolve(outcome === "accepted" ? "accepted" : "queued");
    },
  };
  return {
    outbox,
    finishes,
    reclaim: () => {
      available = true;
    },
    setFailAck: (flag: boolean) => {
      failAck = flag;
    },
    setRecipient: (email: string | null) => {
      recipient = email;
    },
  };
}

function providerMock() {
  const accepted = new Map<string, EmailMessage>();
  const attempts: string[] = [];
  const provider: Provider = {
    name: "fake",
    send: (message, key) => {
      attempts.push(key);
      if (accepted.has(key)) deepEqual(message, accepted.get(key));
      else accepted.set(key, message);
      return Promise.resolve({ outcome: "accepted", messageId: "receipt-1" });
    },
  };
  return { provider, accepted, attempts };
}

const run = (outbox: Outbox, provider: Provider, pin = fingerprint) =>
  processOrderEmails({
    outbox,
    provider,
    fingerprint: pin,
    notBefore: cutoff,
    from: "shop@example.test",
  });

Deno.test("disabled by default and live config requires explicit Auth review", async () => {
  equal(enabledConfig(() => undefined), null);
  await runOrderEmailJob((name) => {
    equal(name, "ORDER_EMAIL_ENABLED");
    return undefined;
  });
  const env: Record<string, string> = {
    ORDER_EMAIL_ENABLED: "true",
    ORDER_EMAIL_PROVIDER: "resend",
    ORDER_EMAIL_DATABASE_URL:
      "postgres://app_order_email_worker:fixture@localhost/postgres",
    ORDER_EMAIL_NOT_BEFORE: cutoff,
    ORDER_EMAIL_FROM: "shop@example.test",
    ORDER_EMAIL_FINGERPRINT_KEY: "ab".repeat(32),
    ORDER_EMAIL_RESEND_API_KEY: "fixture-not-a-real-key",
  };
  let rejected = false;
  try {
    enabledConfig((name) => env[name]);
  } catch {
    rejected = true;
  }
  ok(rejected);
});

Deno.test("concurrent workers and a crash after acceptance reuse one provider delivery", async () => {
  const f = fixture();
  const mock = providerMock();
  f.setFailAck(true);
  const results = await Promise.allSettled([
    run(f.outbox, mock.provider),
    run(f.outbox, mock.provider),
  ]);
  equal(results.filter(({ status }) => status === "rejected").length, 1);
  equal(mock.accepted.size, 1);
  f.reclaim();
  f.setFailAck(false);
  await run(f.outbox, mock.provider);
  equal(mock.accepted.size, 1);
  deepEqual(mock.attempts, [`smartshop-order/${id}`, `smartshop-order/${id}`]);
  deepEqual(f.finishes, [{
    outcome: "accepted",
    messageId: "receipt-1",
    after: 0,
  }]);
  const message = [...mock.accepted.values()][0];
  equal(message.to, "customer@example.test");
  ok(message.text.includes(order));
});

Deno.test("credential rotation stops an in-flight delivery bound to a different account key", async () => {
  const f = fixture();
  const mock = providerMock();
  f.setFailAck(true);
  const original = await createFingerprint(
    "ab".repeat(32),
    "fixture-old-scope",
  );
  const rotated = await createFingerprint("ab".repeat(32), "fixture-new-scope");
  await rejects(run(f.outbox, mock.provider, original));
  f.setFailAck(false);
  f.reclaim();
  await run(f.outbox, mock.provider, rotated);
  equal(mock.attempts.length, 1);
  equal(f.finishes.at(-1)?.outcome, "binding_changed");
});

Deno.test("unverified and changed recipients never go to the adapter", async () => {
  const f = fixture();
  const mock = providerMock();
  f.setRecipient(null);
  await run(f.outbox, mock.provider);
  deepEqual(f.finishes[0], { outcome: "skip", messageId: null, after: 0 });
  f.setRecipient("first@example.test");
  f.reclaim();
  await run(f.outbox, mock.provider);
  f.reclaim();
  f.setRecipient("changed@example.test");
  await run(f.outbox, mock.provider);
  equal(mock.attempts.length, 1);
  equal(f.finishes.at(-1)?.outcome, "binding_changed");
});

Deno.test("worker records transient, uncertain and permanent results without exposing provider data", async () => {
  const cases = [
    { outcome: "retry", retryAfter: 90 },
    { outcome: "uncertain" },
    { outcome: "permanent" },
  ] as const;
  for (const result of cases) {
    const f = fixture();
    await run(f.outbox, { name: "fake", send: () => Promise.resolve(result) });
    deepEqual(f.finishes, [{
      outcome: result.outcome,
      messageId: null,
      after: "retryAfter" in result ? result.retryAfter : 0,
    }]);
  }
  const f = fixture();
  const oldFinish = f.outbox.finish;
  f.outbox.finish = (claim: Claim, outcome, receipt, after) => {
    if (outcome === "accepted") {
      return Promise.reject(new Error("simulated DB failure"));
    }
    return oldFinish(claim, outcome, receipt, after);
  };
  await rejects(run(f.outbox, providerMock().provider));
});

Deno.test("Resend adapter uses provider idempotency and classifies responses via injected fetch", async () => {
  let response = new Response('{"id":"mock-receipt"}', { status: 200 });
  const provider = createResendProvider(
    "fixture-not-a-real-key",
    (input, init) => {
      equal(String(input), "https://api.resend.com/emails");
      equal(new Headers(init?.headers).get("idempotency-key"), "mock-event");
      return Promise.resolve(response);
    },
  );
  const message = {
    from: "from@example.test",
    to: "to@example.test",
    subject: "fixture",
    text: "fixture",
  };
  deepEqual(await provider.send(message, "mock-event"), {
    outcome: "accepted",
    messageId: "mock-receipt",
  });
  response = new Response(null, {
    status: 429,
    headers: { "retry-after": "77" },
  });
  deepEqual(await provider.send(message, "mock-event"), {
    outcome: "retry",
    retryAfter: 77,
  });
  response = new Response(null, { status: 503 });
  deepEqual(await provider.send(message, "mock-event"), {
    outcome: "uncertain",
  });
  response = new Response(null, { status: 409 });
  deepEqual(await provider.send(message, "mock-event"), { outcome: "unknown" });
  response = new Response(null, { status: 422 });
  deepEqual(await provider.send(message, "mock-event"), {
    outcome: "permanent",
  });
});

Deno.test("Resend rejection diagnostics retain status without exposing provider body", async () => {
  const eventId = "e0000000-0000-4000-8000-000000000001";
  const message = {
    from: "onboarding@resend.dev",
    to: "private@example.test",
    subject: "fixture",
    text: "fixture",
  };
  let response = new Response(
    JSON.stringify({
      name: "validation_error",
      message:
        "You can only send testing emails to your own email address (private@example.test).",
      other: "re_fake_secret",
    }),
    { status: 403 },
  );
  const diagnostics: unknown[] = [];
  const provider = createResendProvider(
    "fixture-not-a-real-key",
    () => Promise.resolve(response),
    (details) => diagnostics.push(details),
  );
  deepEqual(await provider.send(message, `smartshop-order/${eventId}`), {
    outcome: "permanent",
  });
  deepEqual(diagnostics[0], {
    event_id: eventId,
    http_status: 403,
    error_name: "validation_error",
    reason: "test_recipient_restricted",
  });
  response = new Response(
    JSON.stringify({
      name: "restricted_api_key",
      message: "This API key is restricted to only send emails",
    }),
    { status: 401 },
  );
  deepEqual(await provider.send(message, "private@example.test"), {
    outcome: "permanent",
  });
  deepEqual(diagnostics[1], {
    event_id: null,
    http_status: 401,
    error_name: "restricted_api_key",
    reason: "key_permission",
  });
  response = new Response("private@example.test".repeat(1000), { status: 503 });
  deepEqual(await provider.send(message, `smartshop-order/${eventId}`), {
    outcome: "uncertain",
  });
  deepEqual(diagnostics[2], {
    event_id: eventId,
    http_status: 503,
    error_name: "unrecognized",
    reason: "unclassified",
  });
  const throwingObserver = createResendProvider(
    "fixture-not-a-real-key",
    () => Promise.resolve(new Response(null, { status: 403 })),
    () => {
      throw new Error("simulated diagnostic failure");
    },
  );
  deepEqual(
    await throwingObserver.send(message, `smartshop-order/${eventId}`),
    {
      outcome: "permanent",
    },
  );
});
