import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  type DeliveryTarget,
  openWorkerPool,
  resolveDeliveryTarget,
  workerDatabase,
} from "./db.ts";
import {
  RecipientConfigurationError,
  recipientPath,
  RecipientRetry,
  resolverEndpoint,
  resolverTokenPattern,
  uuidPattern,
} from "./recipient.ts";
import { type Claim, type Delivery, isMailbox } from "./worker.ts";

type AdminUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string;
  new_email?: string;
};

export function createAuthLookup(
  project: URL,
  key: string,
  fetcher: typeof fetch = fetch,
): (buyerId: string) => Promise<AdminUser | null> {
  const admin = createClient(project.origin, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) =>
        fetcher(input, {
          ...init,
          redirect: "error",
          signal: AbortSignal.timeout(5_000),
        }),
    },
  }).auth.admin;
  return async (buyerId) => {
    try {
      const { data, error } = await admin.getUserById(buyerId);
      if (!error) return data.user;
      if (error.status === 404) return null;
      if (
        !error.status || error.status === 408 || error.status === 429 ||
        error.status >= 500
      ) {
        throw new RecipientRetry();
      }
      throw new RecipientConfigurationError();
    } catch (error) {
      if (error instanceof RecipientConfigurationError) throw error;
      throw new RecipientRetry();
    }
  };
}

export function createRecipientResolver(
  target: (claim: Claim) => Promise<DeliveryTarget | null>,
  readAuthUser: (buyerId: string) => Promise<AdminUser | null>,
) {
  return async (claim: Claim): Promise<Delivery | null> => {
    const row = await target(claim);
    if (!row) return null;
    const { buyer_id, order_id, status, occurred_at, template_version } = row;
    if (!uuidPattern.test(buyer_id)) throw new RecipientConfigurationError();
    const user = await readAuthUser(buyer_id);
    if (user && user.id !== buyer_id) throw new RecipientConfigurationError();
    const recipient = user?.email && isMailbox(user.email) &&
        user.email_confirmed_at &&
        Number.isFinite(Date.parse(user.email_confirmed_at)) &&
        (user.new_email == null || user.new_email === "")
      ? user.email
      : null;
    return { order_id, status, occurred_at, template_version, recipient };
  };
}

export function createRecipientHandler(
  token: string,
  resolve: (claim: Claim) => Promise<Delivery | null>,
) {
  if (!resolverTokenPattern.test(token)) {
    throw new RecipientConfigurationError();
  }
  const encode = new TextEncoder();
  const expected = encode.encode(`Bearer ${token}`);
  const headers = { "Cache-Control": "no-store" };
  const empty = (status: number) => new Response(null, { status, headers });

  return async (request: Request) => {
    if (
      request.method !== "POST" ||
      new URL(request.url).pathname !== recipientPath
    ) return empty(404);
    const received = encode.encode(request.headers.get("Authorization") ?? "");
    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    ) return empty(401);
    const length = request.headers.get("Content-Length") ?? "";
    if (
      request.headers.get("Content-Type") !== "application/json" ||
      !/^\d{1,3}$/.test(length) || Number(length) < 1 || Number(length) > 256
    ) return empty(400);

    const claim: unknown = await request.json().catch(() => null);
    if (
      !claim || typeof claim !== "object" || Object.keys(claim).length !== 2 ||
      !("id" in claim) || typeof claim.id !== "string" ||
      !uuidPattern.test(claim.id) ||
      !("lease_token" in claim) || typeof claim.lease_token !== "string" ||
      !uuidPattern.test(claim.lease_token)
    ) return empty(400);
    try {
      const delivery = await resolve({
        id: claim.id,
        lease_token: claim.lease_token,
      });
      if (!delivery) return empty(204);
      const { order_id, status, occurred_at, template_version, recipient } =
        delivery;
      return Response.json(
        { order_id, status, occurred_at, template_version, recipient },
        { headers },
      );
    } catch (error) {
      return empty(error instanceof RecipientConfigurationError ? 403 : 503);
    }
  };
}

export function resolverConfig(env: (name: string) => string | undefined) {
  if (env("ORDER_EMAIL_RESOLVER_ENABLED") !== "true") return null;
  if (env("ORDER_EMAIL_AUTH_VERIFICATION_REVIEWED") !== "true") {
    throw new RecipientConfigurationError();
  }

  const endpoint = resolverEndpoint(env("ORDER_EMAIL_RESOLVER_URL") ?? "");
  const token = env("ORDER_EMAIL_RESOLVER_TOKEN") ?? "";
  const database = workerDatabase(env("ORDER_EMAIL_DATABASE_URL") ?? "", false);
  const project = new URL(env("ORDER_EMAIL_AUTH_PROJECT_URL") ?? "");
  const key = env("ORDER_EMAIL_AUTH_ADMIN_KEY") ?? "";
  const projectRef = /^([a-z0-9]{20})\.supabase\.co$/.exec(project.hostname)
    ?.[1];
  if (
    !projectRef || project.origin !== `https://${projectRef}.supabase.co` ||
    project.pathname !== "/" || project.username || project.password ||
    project.search || project.hash ||
    database.username !== `app_order_email_worker.${projectRef}` ||
    !resolverTokenPattern.test(token) || !key ||
    key.startsWith("sb_publishable_")
  ) throw new RecipientConfigurationError();
  return { endpoint, token, database, project, key };
}

if (import.meta.main) {
  try {
    const config = resolverConfig((name) => Deno.env.get(name));
    if (config) {
      const pool = await openWorkerPool(config.database, false);
      try {
        const resolve = createRecipientResolver(
          (claim) => resolveDeliveryTarget(pool, claim),
          createAuthLookup(config.project, config.key),
        );
        const server = Deno.serve(
          {
            hostname: "127.0.0.1",
            port: Number(config.endpoint.port),
            onListen: () => {},
          },
          createRecipientHandler(config.token, resolve),
        );
        await server.finished;
      } finally {
        await pool.end({ timeout: 5 });
      }
    }
  } catch {
    console.error("Order email recipient resolver failed.");
    Deno.exitCode = 1;
  }
}
