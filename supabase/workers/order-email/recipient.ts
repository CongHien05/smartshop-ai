import type { Claim, Delivery } from "./worker.ts";

export const recipientPath = "/v1/order-email/recipient";
export const resolverTokenPattern = /^[0-9a-f]{64}$/;
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export class RecipientRetry extends Error {
  constructor() {
    super("Recipient lookup temporarily unavailable.");
  }
}

export class RecipientConfigurationError extends Error {
  constructor() {
    super("Recipient resolver authorization or configuration failed.");
  }
}

export function resolverEndpoint(value: string): URL {
  const url = new URL(value);
  if (
    url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port ||
    url.pathname !== recipientPath || url.username || url.password ||
    url.search || url.hash
  ) throw new RecipientConfigurationError();
  return url;
}

export function createRecipientClient(
  endpoint: URL,
  token: string,
  fetcher: typeof fetch = fetch,
) {
  return async (claim: Claim): Promise<Delivery | null> => {
    try {
      const response = await fetcher(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(claim),
        redirect: "error",
        signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 204) return null;
      if (response.status === 200) {
        const delivery = await response.json() as Delivery;
        if (
          !delivery || typeof delivery.order_id !== "string" ||
          !uuidPattern.test(delivery.order_id) ||
          typeof delivery.occurred_at !== "string" ||
          !Number.isFinite(Date.parse(delivery.occurred_at)) ||
          !Number.isInteger(delivery.template_version) ||
          typeof delivery.status !== "string" ||
          (delivery.recipient !== null &&
            typeof delivery.recipient !== "string")
        ) throw new RecipientConfigurationError();
        return delivery;
      }
      await response.body?.cancel();
      if (response.status === 429 || response.status === 503) {
        throw new RecipientRetry();
      }
      throw new RecipientConfigurationError();
    } catch (error) {
      if (error instanceof RecipientConfigurationError) throw error;
      throw new RecipientRetry();
    }
  };
}
