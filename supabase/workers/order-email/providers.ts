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
        await response.body?.cancel();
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
