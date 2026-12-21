import { ApiError } from "./http.ts";

export type QuotaScope =
  | "media_upload"
  | "ai_chat"
  | "checkout_confirm"
  | "recommendations";

export type QuotaRule = Readonly<{
  limit: number;
  windowMs: number;
}>;

export const DEFAULT_QUOTA_RULES: Readonly<Record<QuotaScope, QuotaRule>> =
  Object.freeze({
    // API §12.1 & Spec AC15: 10 combined image + video upload grants per Seller per 60s.
    recommendations: Object.freeze({ limit: 30, windowMs: 60_000 }),
    media_upload: Object.freeze({ limit: 10, windowMs: 60_000 }),
    // API §12.1 & Spec AC15: 6 AI requests per buyer per 60s.
    ai_chat: Object.freeze({ limit: 6, windowMs: 60_000 }),
    // API §12.1: 30 checkout confirm requests (including reconciliation retries) per buyer per 60s.
    checkout_confirm: Object.freeze({ limit: 30, windowMs: 60_000 }),
  });

export type QuotaDecision =
  | { allowed: true; remaining: number; resetAtMs: number }
  | { allowed: false; retryAfterSeconds: number };

export class QuotaUnavailableError extends Error {
  constructor(message = "Shared quota store unavailable.") {
    super(message);
    this.name = "QuotaUnavailableError";
  }
}

export interface QuotaStore {
  consume(
    scope: QuotaScope,
    actorId: string,
    nowMs?: number,
  ): Promise<QuotaDecision>;
}

/**
 * Enforces shared per-actor rate limits before business logic or storage I/O.
 * Fails closed with 503 SERVICE_UNAVAILABLE if the backing counter fails (AC15).
 */
export async function enforceQuota(
  quota: QuotaStore | undefined,
  scope: QuotaScope,
  actorId: string,
  nowMs?: number,
): Promise<void> {
  if (!quota) return;
  let decision: QuotaDecision;
  try {
    decision = await quota.consume(scope, actorId, nowMs);
  } catch (error) {
    if (error instanceof QuotaUnavailableError) {
      throw new ApiError("SERVICE_UNAVAILABLE");
    }
    throw new ApiError("SERVICE_UNAVAILABLE");
  }
  if (!decision.allowed) {
    throw new ApiError("RATE_LIMITED", decision.retryAfterSeconds);
  }
}

/**
 * Production fail-closed quota store used when Q3 distributed Redis infrastructure
 * has not been approved/configured in environment variables.
 * Never silently falls back to per-instance memory in production entrypoints.
 */
export function createFailClosedQuotaStore(
  reason = "Distributed quota store is not configured.",
): QuotaStore {
  return {
    consume(): Promise<QuotaDecision> {
      return Promise.reject(new QuotaUnavailableError(reason));
    },
  };
}

// Atomic Redis Lua sliding-window script:
// KEYS[1] = scoped actor bucket key
// ARGV[1] = windowMs, ARGV[2] = limit, ARGV[3] = unique member
// Returns: { 1, remaining, resetAtMs } when allowed, or { 0, retryAfterSeconds } when limited.
const REDIS_SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local clock = redis.call('TIME')
local now_ms = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
local window_ms = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local member = ARGV[3]
local cutoff = now_ms - window_ms

redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)
local count = redis.call('ZCARD', key)
if count >= limit then
  if redis.call('PTTL', key) < 0 then
    redis.call('PEXPIRE', key, window_ms)
  end
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local oldest_ts = tonumber(oldest[2]) or now_ms
  local wait_ms = math.max(1, oldest_ts + window_ms - now_ms)
  local retry_sec = math.max(1, math.ceil(wait_ms / 1000))
  return { 0, retry_sec }
end

redis.call('ZADD', key, now_ms, member)
redis.call('PEXPIRE', key, window_ms)
local first = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local first_ts = tonumber(first[2]) or now_ms
return { 1, limit - (count + 1), first_ts + window_ms }
`.trim();

/**
 * Distributed HTTPS Redis REST sliding-window quota adapter (Q3).
 * Executes a single atomic Lua EVAL per consume() call.
 * Requires explicit configuration; makes zero network calls until invoked.
 */
export function createRedisRestQuotaStore(
  {
    restUrl,
    restToken,
    keyPrefix = "smartshop:quota:v1",
    rules = DEFAULT_QUOTA_RULES,
    timeoutMs = 2_000,
    allowHttpLoopback = false,
    fetchImpl = fetch,
    actorKeySecret = restToken,
  }: {
    restUrl: string;
    restToken: string;
    keyPrefix?: string;
    rules?: Readonly<Record<QuotaScope, QuotaRule>>;
    timeoutMs?: number;
    allowHttpLoopback?: boolean;
    fetchImpl?: typeof fetch;
    actorKeySecret?: string;
  },
): QuotaStore {
  let parsed: URL;
  try {
    parsed = new URL(restUrl);
  } catch {
    throw new Error("Invalid SMARTSHOP_REDIS_REST_URL.");
  }
  const isAllowedLoopbackHttp = allowHttpLoopback &&
    parsed.protocol === "http:" &&
    (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
  if (
    (parsed.protocol !== "https:" && !isAllowedLoopbackHttp) ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error(
      "SMARTSHOP_REDIS_REST_URL must use HTTPS without credentials.",
    );
  }
  if (!restToken || !restToken.trim()) {
    throw new Error("Missing SMARTSHOP_REDIS_REST_TOKEN.");
  }
  const endpoint = parsed.href.replace(/\/+$/, "");
  const actorKey = crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(actorKeySecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  return {
    async consume(
      scope: QuotaScope,
      actorId: string,
      _nowMs?: number,
    ): Promise<QuotaDecision> {
      const rule = rules[scope];
      if (!rule || rule.limit < 1 || rule.windowMs < 1) {
        throw new QuotaUnavailableError("Invalid quota rule.");
      }
      if (!actorId || !actorId.trim()) {
        throw new QuotaUnavailableError("Invalid quota actor.");
      }
      const digest = new Uint8Array(
        await crypto.subtle.sign(
          "HMAC",
          await actorKey,
          new TextEncoder().encode(
            JSON.stringify([keyPrefix, scope, actorId.trim().toLowerCase()]),
          ),
        ),
      );
      const pseudonym = Array.from(
        digest,
        (byte) => byte.toString(16).padStart(2, "0"),
      ).join("");
      const key = `${keyPrefix}:${scope}:${pseudonym}`;
      const member = crypto.randomUUID();

      let res: Response;
      try {
        res = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${restToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify([
            "EVAL",
            REDIS_SLIDING_WINDOW_LUA,
            "1",
            key,
            String(rule.windowMs),
            String(rule.limit),
            member,
          ]),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new QuotaUnavailableError("Redis quota request failed.");
      }

      if (!res.ok) {
        throw new QuotaUnavailableError(`Redis quota HTTP ${res.status}.`);
      }

      let payload: unknown;
      try {
        payload = await res.json();
      } catch {
        throw new QuotaUnavailableError("Invalid Redis quota JSON.");
      }

      if (
        !payload || typeof payload !== "object" ||
        Object.hasOwn(payload, "error")
      ) {
        throw new QuotaUnavailableError("Redis EVAL returned an error.");
      }
      const result = (payload as { result?: unknown }).result;
      if (!Array.isArray(result) || result.length < 2) {
        throw new QuotaUnavailableError("Malformed Redis EVAL result.");
      }

      const allowedFlag = Number(result[0]);
      if (allowedFlag === 1) {
        const remaining = Number(result[1]);
        const resetAtMs = Number(result[2]);
        if (!Number.isFinite(remaining) || !Number.isFinite(resetAtMs)) {
          throw new QuotaUnavailableError("Invalid Redis quota numbers.");
        }
        return { allowed: true, remaining, resetAtMs };
      }
      if (allowedFlag === 0) {
        const retryAfterSeconds = Number(result[1]);
        if (
          !Number.isSafeInteger(retryAfterSeconds) || retryAfterSeconds < 1
        ) {
          throw new QuotaUnavailableError("Invalid Redis retry_after value.");
        }
        return { allowed: false, retryAfterSeconds };
      }

      throw new QuotaUnavailableError("Unexpected Redis quota decision flag.");
    },
  };
}

/**
 * Shared sliding-window in-memory quota store strictly for local/mock tests.
 * MUST NOT be wired as the default distributed rate limiter in production entrypoints.
 */
export function createMemoryQuotaStore(
  {
    rules = DEFAULT_QUOTA_RULES,
    now = () => Date.now(),
  }: {
    rules?: Readonly<Record<QuotaScope, QuotaRule>>;
    now?: () => number;
  } = {},
) {
  const buckets = new Map<string, number[]>();
  let unavailable = false;

  const store: QuotaStore & {
    setUnavailable(flag: boolean): void;
    reset(): void;
  } = {
    setUnavailable(flag: boolean) {
      unavailable = flag;
    },

    reset() {
      buckets.clear();
    },

    consume(
      scope: QuotaScope,
      actorId: string,
      nowMs = now(),
    ): Promise<QuotaDecision> {
      if (unavailable) {
        return Promise.reject(new QuotaUnavailableError());
      }
      const rule = rules[scope];
      if (!rule || rule.limit < 1 || rule.windowMs < 1) {
        return Promise.reject(new QuotaUnavailableError("Invalid quota rule."));
      }
      const key = `${scope}:${actorId.toLowerCase()}`;
      const cutoff = nowMs - rule.windowMs;
      const existing = buckets.get(key) ?? [];
      const active = existing.filter((ts) => ts > cutoff);

      if (active.length >= rule.limit) {
        buckets.set(key, active);
        const oldest = active[0];
        const waitMs = Math.max(1, oldest + rule.windowMs - nowMs);
        const retryAfterSeconds = Math.max(1, Math.ceil(waitMs / 1000));
        return Promise.resolve({
          allowed: false,
          retryAfterSeconds,
        });
      }

      active.push(nowMs);
      buckets.set(key, active);
      const resetAtMs = active[0] + rule.windowMs;
      return Promise.resolve({
        allowed: true,
        remaining: rule.limit - active.length,
        resetAtMs,
      });
    },
  };

  return store;
}
