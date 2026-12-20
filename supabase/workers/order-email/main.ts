import postgres from "postgres";
import { createOutbox } from "./db.ts";
import { createResendProvider, type Provider } from "./providers.ts";
import { createFingerprint, isMailbox, processOrderEmails } from "./worker.ts";

export function enabledConfig(env: (name: string) => string | undefined) {
  if (env("ORDER_EMAIL_ENABLED") !== "true") return null;

  const mode = env("ORDER_EMAIL_PROVIDER") ?? "fake";
  if (mode !== "fake" && mode !== "resend") {
    throw new Error("Invalid order email provider.");
  }

  const database = new URL(env("ORDER_EMAIL_DATABASE_URL") ?? "");
  const loopback = database.hostname === "127.0.0.1";
  if (
    !["postgres:", "postgresql:"].includes(database.protocol) ||
    !/^app_order_email_worker(?:\.[a-z0-9]{20})?$/.test(database.username) ||
    !database.hostname || !database.password || database.search ||
    database.hash ||
    (mode === "fake" && !loopback) || (mode === "resend" && loopback)
  ) throw new Error("Invalid order email worker database configuration.");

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
  return { mode, database, notBefore, from, fingerprintKey, apiKey };
}

export async function runOrderEmailJob(
  env: (name: string) => string | undefined,
) {
  const config = enabledConfig(env);
  if (!config) return;

  const pool = postgres(config.database.href, {
    max: 1,
    ssl: config.mode === "fake" ? false : { rejectUnauthorized: true },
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
        and (${config.mode} = 'fake' or exists (select from pg_catalog.pg_stat_ssl
          where pid=pg_catalog.pg_backend_pid() and ssl))
      as ok from pg_catalog.pg_roles where rolname=current_user
    `;
    if (!identity?.ok) throw new Error("Unsafe order email database role.");

    const provider: Provider = config.apiKey
      ? createResendProvider(config.apiKey)
      : {
        name: "fake",
        send: (_message, key) =>
          Promise.resolve({
            outcome: "accepted",
            messageId: `fake-${key.slice(-36)}`,
          }),
      };

    await processOrderEmails({
      outbox: createOutbox(pool),
      provider,
      // Prevent reuse of an idempotency key across provider credential scopes.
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
  } catch {
    // Errors from connectors may contain SQL parameters or provider values.
    console.error("Order email worker failed.");
    Deno.exitCode = 1;
  }
}
