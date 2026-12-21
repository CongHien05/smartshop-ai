import { deepEqual, equal, rejects } from "node:assert/strict";
import {
  createRecipientClient,
  RecipientConfigurationError,
  RecipientRetry,
} from "./recipient.ts";
import {
  createAuthLookup,
  createRecipientHandler,
  createRecipientResolver,
  resolverConfig,
} from "./resolver.ts";

const claim = {
  id: "10000000-0000-4000-8000-000000000001",
  lease_token: "10000000-0000-4000-8000-000000000002",
};
const buyer = "10000000-0000-4000-8000-000000000003";
const target = {
  buyer_id: buyer,
  order_id: "10000000-0000-4000-8000-000000000004",
  status: "confirmed",
  occurred_at: "2026-12-21T00:00:00Z",
  template_version: 1,
} as const;
const verified = {
  id: buyer,
  email: "verified@example.test",
  email_confirmed_at: "2026-12-20T10:00:00Z",
};
const token = "cd".repeat(32);
const url = new URL("http://127.0.0.1:35223/v1/order-email/recipient");

Deno.test("resolver is disabled by default and binds Auth project to the worker DSN", () => {
  equal(resolverConfig(() => undefined), null);
  const env: Record<string, string> = {
    ORDER_EMAIL_RESOLVER_ENABLED: "true",
    ORDER_EMAIL_AUTH_VERIFICATION_REVIEWED: "true",
    ORDER_EMAIL_RESOLVER_URL: url.href,
    ORDER_EMAIL_RESOLVER_TOKEN: token,
    ORDER_EMAIL_DATABASE_URL:
      "postgres://app_order_email_worker.abcdefghijklmnopqrst:fixture@db.example.test/postgres",
    ORDER_EMAIL_AUTH_PROJECT_URL: "https://abcdefghijklmnopqrst.supabase.co",
    ORDER_EMAIL_AUTH_ADMIN_KEY: "fixture-only",
  };
  equal(
    resolverConfig((key) => env[key])?.project.hostname,
    "abcdefghijklmnopqrst.supabase.co",
  );
  env.ORDER_EMAIL_AUTH_PROJECT_URL = "https://zyxwvutsrqponmlkjihg.supabase.co";
  let rejected = false;
  try {
    resolverConfig((key) => env[key]);
  } catch (error) {
    rejected = error instanceof RecipientConfigurationError;
  }
  equal(rejected, true);
});

Deno.test("Auth Admin SDK performs only a getUserById and maps status conservatively", async () => {
  let status = 200;
  let body: object = verified;
  const lookup = createAuthLookup(
    new URL("https://abcdefghijklmnopqrst.supabase.co"),
    "fixture-only",
    (input, init) => {
      equal(
        String(input),
        "https://abcdefghijklmnopqrst.supabase.co/auth/v1/admin/users/" + buyer,
      );
      equal(init?.method, "GET");
      equal(init?.redirect, "error");
      return Promise.resolve(Response.json(body, { status }));
    },
  );
  deepEqual(await lookup(buyer), verified);
  body = { code: "not_found", message: "fixture" };
  status = 404;
  equal(await lookup(buyer), null);
  status = 429;
  await rejects(lookup(buyer), RecipientRetry);
  status = 503;
  await rejects(lookup(buyer), RecipientRetry);
  for (const code of [401, 403]) {
    status = code;
    await rejects(lookup(buyer), RecipientConfigurationError);
  }
});

Deno.test("stale lease and unconfirmed or changing email never produce a recipient", async () => {
  let authCalls = 0;
  const stale = createRecipientResolver(() => Promise.resolve(null), () => {
    authCalls++;
    return Promise.resolve(verified);
  });
  equal(await stale(claim), null);
  equal(authCalls, 0);
  const resolve = (
    user: typeof verified | Omit<typeof verified, "email_confirmed_at"> | null,
  ) =>
    createRecipientResolver(() => Promise.resolve(target), (id) => {
      equal(id, buyer);
      return Promise.resolve(user);
    })(claim);
  equal((await resolve(null))?.recipient, null);
  equal((await resolve({ id: buyer, email: verified.email }))?.recipient, null);
  const changing = { ...verified, new_email: "changing@example.test" };
  equal((await resolve(changing))?.recipient, null);
  await rejects(
    resolve({ ...verified, id: claim.id }),
    RecipientConfigurationError,
  );
  const result = await resolve(verified);
  equal(result?.recipient, verified.email);
  equal(Object.hasOwn(result!, "buyer_id"), false);
});

Deno.test("loopback handler rejects unauthenticated or caller-supplied buyer IDs", async () => {
  let calls = 0;
  const handler = createRecipientHandler(token, (input) => {
    calls++;
    deepEqual(input, claim);
    return Promise.resolve({ ...target, recipient: verified.email });
  });
  const post = (input: object, authorization: string) => {
    const body = JSON.stringify(input);
    return handler(
      new Request(url, {
        method: "POST",
        headers: {
          Authorization: authorization,
          "Content-Type": "application/json",
          "Content-Length": String(body.length),
        },
        body,
      }),
    );
  };
  equal((await post(claim, "Bearer inappropriate")).status, 401);
  equal(
    (await post({ ...claim, buyer_id: buyer }, "Bearer " + token)).status,
    400,
  );
  equal(calls, 0);

  const client = createRecipientClient(
    url,
    token,
    (_input, init) =>
      post(
        JSON.parse(String(init?.body)),
        new Headers(init?.headers).get("Authorization") ?? "",
      ),
  );
  const resolved = await client(claim);
  equal(resolved?.recipient, verified.email);
  equal(Boolean(resolved && Object.hasOwn(resolved, "buyer_id")), false);
  equal(calls, 1);

  const retryClient = createRecipientClient(
    url,
    token,
    () => Promise.resolve(new Response(null, { status: 503 })),
  );
  await rejects(retryClient(claim), RecipientRetry);
  const deniedClient = createRecipientClient(
    url,
    token,
    () => Promise.resolve(new Response(null, { status: 403 })),
  );
  await rejects(deniedClient(claim), RecipientConfigurationError);
});
