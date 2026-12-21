import { createOutbox, openWorkerPool, workerDatabase } from "./db.ts";
import { restrictTestOutbox, testDeliveryScope } from "./one-shot.ts";
import { createResendProvider, type Provider } from "./providers.ts";
import {
  createRecipientClient,
  RecipientConfigurationError,
  resolverEndpoint,
  resolverTokenPattern,
} from "./recipient.ts";
import { createFingerprint, isMailbox, processOrderEmails } from "./worker.ts";

export function enabledConfig(env: (name: string) => string | undefined) {
  if (env("ORDER_EMAIL_ENABLED") !== "true") return null;

  const mode = env("ORDER_EMAIL_PROVIDER") ?? "fake";
  if (mode !== "fake" && mode !== "resend") {
    throw new Error("Invalid order email provider.");
  }

  const database = workerDatabase(
    env("ORDER_EMAIL_DATABASE_URL") ?? "",
    mode === "fake",
  );
  const notBefore = env("ORDER_EMAIL_NOT_BEFORE") ?? "";
  const from = env("ORDER_EMAIL_FROM") ?? "";
  const fingerprintKey = env("ORDER_EMAIL_FINGERPRINT_KEY") ?? "";
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(notBefore) ||
    !Number.isFinite(Date.parse(notBefore)) || !isMailbox(from) ||
    !/^[a-fA-F0-9]{64}$/.test(fingerprintKey)
  ) throw new Error("Invalid order email activation configuration.");

  const apiKey = mode === "resend"
    ? env("ORDER_EMAIL_RESEND_API_KEY")
    : undefined;
  if (
    mode === "resend" &&
    (!apiKey || env("ORDER_EMAIL_AUTH_VERIFICATION_REVIEWED") !== "true")
  ) {
    throw new Error(
      "Live order email requires verified Auth configuration and a provider key.",
    );
  }
  const endpoint = resolverEndpoint(env("ORDER_EMAIL_RESOLVER_URL") ?? "");
  const token = env("ORDER_EMAIL_RESOLVER_TOKEN") ?? "";
  if (!resolverTokenPattern.test(token)) {
    throw new RecipientConfigurationError();
  }
  const testScope = testDeliveryScope(from, mode, env);

  return {
    mode,
    database,
    notBefore,
    from,
    fingerprintKey,
    apiKey,
    endpoint,
    token,
    testScope,
  };
}

export async function runOrderEmailJob(
  env: (name: string) => string | undefined,
) {
  const config = enabledConfig(env);
  if (!config) return;

  const pool = await openWorkerPool(config.database, config.mode === "fake");
  try {
    const provider: Provider = config.apiKey
      ? createResendProvider(
        config.apiKey,
        fetch,
        (details) =>
          console.warn(JSON.stringify({ provider: "resend", ...details })),
      )
      : {
        name: "fake",
        send: (_message, key) =>
          Promise.resolve({
            outcome: "accepted",
            messageId: `fake-${key.slice(-36)}`,
          }),
      };
    const outbox = createOutbox(
      pool,
      createRecipientClient(config.endpoint, config.token),
      config.testScope?.eventIds.length === 1
        ? config.testScope.eventIds[0]
        : undefined,
    );
    await processOrderEmails({
      outbox: config.testScope
        ? restrictTestOutbox(outbox, config.testScope)
        : outbox,
      provider,
      fingerprint: await createFingerprint(
        config.fingerprintKey,
        config.apiKey,
      ),
      notBefore: config.notBefore,
      from: config.from,
      onResult: (eventId, state) =>
        console.info(JSON.stringify({ event_id: eventId, state })),
    });
  } finally {
    await pool.end({ timeout: 5 });
  }
}

if (import.meta.main) {
  try {
    await runOrderEmailJob((name) => Deno.env.get(name));
  } catch (error) {
    // Report only fixed messages; SDK/connector errors may include sensitive data.
    console.error(
      error instanceof RecipientConfigurationError
        ? "Order email recipient resolver authorization or configuration failed."
        : "Order email worker failed.",
    );
    Deno.exitCode = 1;
  }
}
