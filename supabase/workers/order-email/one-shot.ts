import { RecipientConfigurationError, uuidPattern } from "./recipient.ts";
import { isMailbox, type Outbox } from "./worker.ts";

export const testSender = "onboarding@resend.dev";

export function testDeliveryScope(
  from: string,
  mode: string,
  env: (name: string) => string | undefined,
) {
  if (!from.toLowerCase().endsWith("@resend.dev")) return null;

  const oneShot = env("ORDER_EMAIL_TEST_ONE_SHOT");
  const inbox = env("ORDER_EMAIL_TEST_INBOX") ?? "";
  const eventIds = (env("ORDER_EMAIL_TEST_EVENT_IDS") ?? "").split(",");
  const count = env("ORDER_EMAIL_TEST_EVENT_COUNT") ?? "6";
  if (
    mode !== "resend" || from !== testSender || oneShot !== "true" ||
    !isMailbox(inbox) ||
    /@resend\.dev$|\.(?:test|invalid|localhost|example)$/i.test(inbox) ||
    (count !== "1" && count !== "6") ||
    eventIds.length !== Number(count) ||
    new Set(eventIds).size !== Number(count) ||
    eventIds.some((id) => !uuidPattern.test(id))
  ) throw new RecipientConfigurationError();

  return { inbox, eventIds };
}

/** Hold the single approved run to its exact event count and stop before preparing a
 * delivery when its authoritative recipient or event is outside the scope. */
export function restrictTestOutbox(
  outbox: Outbox,
  scope: NonNullable<ReturnType<typeof testDeliveryScope>>,
): Outbox {
  const remaining = new Set(scope.eventIds);
  return {
    ...outbox,
    async claim(notBefore) {
      if (remaining.size === 0) return null;
      const claim = await outbox.claim(notBefore);
      if (!claim || !remaining.delete(claim.id)) {
        throw new RecipientConfigurationError();
      }
      return claim;
    },
    async resolve(claim) {
      const delivery = await outbox.resolve(claim);
      if (delivery?.recipient !== scope.inbox) {
        throw new RecipientConfigurationError();
      }
      return delivery;
    },
    async finish(claim, outcome, messageId, retryAfter) {
      const state = await outbox.finish(claim, outcome, messageId, retryAfter);
      if (outcome !== "accepted" || state !== "accepted") {
        throw new RecipientConfigurationError();
      }
      return state;
    },
  };
}
