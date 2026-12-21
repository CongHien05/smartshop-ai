import type { EmailMessage, Provider } from "./providers.ts";
import { RecipientRetry } from "./recipient.ts";

const statusLabels = {
  pending: "Đã đặt đơn",
  confirmed: "Đơn đã được xác nhận",
  shipping: "Đơn đang giao",
  delivered: "Đơn đã giao",
  cancelled: "Đơn đã hủy",
} as const;

export type Claim = { id: string; lease_token: string };
export type Delivery = {
  order_id: string;
  status: keyof typeof statusLabels;
  occurred_at: string;
  template_version: number;
  recipient: string | null;
};
export type FinishOutcome =
  | "accepted"
  | "skip"
  | "retry"
  | "uncertain"
  | "permanent"
  | "unknown"
  | "binding_changed";

export type FinishedState =
  | "queued"
  | "accepted"
  | "skipped"
  | "failed"
  | "unknown";

export interface Outbox {
  claim(notBefore: string): Promise<Claim | null>;
  resolve(claim: Claim): Promise<Delivery | null>;
  prepare(
    claim: Claim,
    provider: Provider["name"],
    fingerprint: string,
  ): Promise<boolean>;
  finish(
    claim: Claim,
    outcome: FinishOutcome,
    messageId: string | null,
    retryAfter: number,
  ): Promise<FinishedState | null>;
}

export function isMailbox(value: string): boolean {
  return value.length <= 254 &&
    /^[^\s\p{Cc}@<>,;:"]+@[^\s\p{Cc}@<>,;:"]+$/u.test(
      value,
    );
}

export async function createFingerprint(
  hexSecret: string,
  providerScope = "fake",
) {
  if (!/^[a-fA-F0-9]{64}$/.test(hexSecret)) {
    throw new Error("Invalid order email fingerprint configuration.");
  }
  const material = Uint8Array.fromHex(hexSecret);
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      "raw",
      material,
      {
        name: "HMAC",
        hash: "SHA-256",
      },
      false,
      ["sign"],
    );
  } finally {
    material.fill(0);
  }
  const encode = new TextEncoder();
  return async (message: EmailMessage) => {
    const signable = encode.encode(
      JSON.stringify([
        providerScope,
        message.from,
        message.to,
        message.subject,
        message.text,
      ]),
    );
    return new Uint8Array(await crypto.subtle.sign("HMAC", key, signable))
      .toHex();
  };
}

export async function processOrderEmails(options: {
  outbox: Outbox;
  provider: Provider;
  fingerprint: (message: EmailMessage) => Promise<string>;
  notBefore: string;
  from: string;
  onResult?: (eventId: string, state: FinishedState | "lease_lost") => void;
}): Promise<void> {
  const { outbox, provider, notBefore, from, fingerprint, onResult } = options;

  // One short SQL claim and one provider request at a time; each run is bounded.
  for (let processed = 0; processed < 20; processed++) {
    const claim = await outbox.claim(notBefore);
    if (!claim) return;

    const finish = async (
      outcome: FinishOutcome,
      messageId: string | null = null,
      after = 0,
    ) => {
      const state = await outbox.finish(claim, outcome, messageId, after);
      onResult?.(claim.id, state ?? "lease_lost");
    };

    const resolve = async () => {
      try {
        const delivery = await outbox.resolve(claim);
        if (!delivery) onResult?.(claim.id, "lease_lost");
        return delivery;
      } catch (error) {
        if (!(error instanceof RecipientRetry)) throw error;
        await finish("retry");
        return null;
      }
    };

    const delivery = await resolve();
    if (!delivery) continue;
    if (!delivery.recipient || !isMailbox(delivery.recipient)) {
      await finish("skip");
      continue;
    }
    const label = statusLabels[delivery.status];
    if (delivery.template_version !== 1 || !label) {
      await finish("binding_changed");
      continue;
    }

    const message = {
      from,
      to: delivery.recipient,
      subject: label,
      text: `${label}\nĐơn hàng: ${delivery.order_id}\nThời điểm (UTC): ${
        new Date(delivery.occurred_at).toISOString()
      }`,
    };
    const pinned = await outbox.prepare(
      claim,
      provider.name,
      await fingerprint(message),
    );
    if (!pinned) {
      await finish("binding_changed");
      continue;
    }

    // Re-check the authoritative recipient and time remaining after storing the
    // payload binding, before the outgoing request. No DB lock is held for I/O.
    const current = await resolve();
    if (!current) continue;
    if (current.recipient !== message.to) {
      await finish("binding_changed");
      continue;
    }

    const result = await provider.send(message, `smartshop-order/${claim.id}`);
    await finish(
      result.outcome,
      result.outcome === "accepted" ? result.messageId : null,
      result.outcome === "retry" ? result.retryAfter ?? 0 : 0,
    );
  }
}
