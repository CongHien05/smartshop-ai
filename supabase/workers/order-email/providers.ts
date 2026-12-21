export type EmailMessage = {
  from: string;
  to: string;
  subject: string;
  text: string;
};

export type ProviderResult =
  | { outcome: "accepted"; messageId: string }
  | { outcome: "retry"; retryAfter?: number }
  | { outcome: "uncertain" | "permanent" | "unknown" };

export interface Provider {
  name: "fake" | "resend";
  send(message: EmailMessage, idempotencyKey: string): Promise<ProviderResult>;
}

export type ResendRejection = {
  event_id: string | null;
  http_status: number;
  error_name: string;
  reason: string;
};

const resendErrorNames = new Set([
  "validation_error",
  "missing_required_field",
  "invalid_idempotency_key",
  "invalid_api_key",
  "missing_api_key",
  "restricted_api_key",
  "invalid_permission",
  "suspended_api_key",
  "email_above_quota",
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
  "rate_limit_exceeded",
  "application_error",
  "internal_server_error",
]);

async function readRejection(
  response: Response,
): Promise<Record<string, unknown>> {
  const reader = response.body?.getReader();
  if (!reader) return {};
  let size = 0;
  let body = "";
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        const data: unknown = JSON.parse(body + decoder.decode());
        return data && typeof data === "object"
          ? data as Record<string, unknown>
          : {};
      }
      size += value.byteLength;
      if (size > 8192) return {};
      body += decoder.decode(value, { stream: true });
    }
  } catch {
    return {};
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function rejectionReason(message: unknown): string {
  if (typeof message !== "string") return "unclassified";
  if (/only send testing emails? to your own email address/i.test(message)) {
    return "test_recipient_restricted";
  }
  if (/domain.{0,250}(?:not verified|verify)/i.test(message)) {
    return "sender_domain_unverified";
  }
  if (/api key.{0,100}(?:invalid|not active|suspended)/i.test(message)) {
    return "key_invalid_or_inactive";
  }
  if (/restricted to only send emails|missing required scopes/i.test(message)) {
    return "key_permission";
  }
  return "unclassified";
}

function retryAfter(value: string | null): number {
  if (!value) return 0;
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - Date.now()) / 1000);
  return Number.isNaN(seconds) ? 0 : Math.max(0, Math.min(seconds, 86400));
}

export function createResendProvider(
  apiKey: string,
  fetcher: typeof fetch = fetch,
  onRejection?: (details: ResendRejection) => void,
): Provider {
  return {
    name: "resend",
    async send(message, idempotencyKey) {
      try {
        const response = await fetcher("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          redirect: "error",
          signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({ ...message, to: [message.to] }),
        });
        if (response.ok) {
          const data = await response.json() as { id?: unknown } | null;
          if (
            typeof data?.id === "string" &&
            /^[A-Za-z0-9_-]{1,128}$/.test(data.id)
          ) {
            return { outcome: "accepted", messageId: data.id };
          }
          return { outcome: "uncertain" };
        }
        if (onRejection) {
          // Only emit allowlisted codes and the existing event identifier.
          // Provider response bodies may contain customer data.
          try {
            const data = await readRejection(response);
            onRejection({
              event_id:
                /^smartshop-order\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i
                  .exec(idempotencyKey)?.[1] ?? null,
              http_status: response.status,
              error_name: typeof data.name === "string" &&
                  resendErrorNames.has(data.name)
                ? data.name
                : "unrecognized",
              reason: rejectionReason(data.message),
            });
          } catch {
            // Diagnostics must never change delivery classification.
          }
        } else {
          await response.body?.cancel();
        }
        if (response.status === 429) {
          return {
            outcome: "retry",
            retryAfter: retryAfter(response.headers.get("Retry-After")),
          };
        }
        if (response.status === 409) return { outcome: "unknown" };
        if (response.status === 408 || response.status >= 500) {
          return { outcome: "uncertain" };
        }
        return { outcome: "permanent" };
      } catch {
        // The relay may already have accepted a request that lost its response.
        return { outcome: "uncertain" };
      }
    },
  };
}
