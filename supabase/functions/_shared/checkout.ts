import type { Actor, createAuthVerifier } from "./auth.ts";
import {
  DatabaseTransactionError,
  type TransactionQuery,
  withActorTransaction,
} from "./db.ts";
import { ApiError, type ErrorCode } from "./http.ts";
import {
  computeCheckoutRequestHash,
  type createQuoteSigner,
  type PaymentMethod,
} from "./quote_token.ts";
import { createRouter, type HandlerInput } from "./router.ts";
import { enforceQuota, type QuotaStore } from "./video_quota.ts";

type QuoteSigner = Awaited<ReturnType<typeof createQuoteSigner>>;

type SqlQuoteRow = {
  shop_id: string;
  total_amount: string;
  items: {
    cart_item_id: string;
    product_id: string;
    product_name: string;
    quantity: number;
    unit_price: string;
  }[];
};

type RegisterResult =
  | { action: "proceed"; request_id: string }
  | { action: "conflict" }
  | { action: "expired" }
  | { action: "succeeded"; order_id: string }
  | { action: "rejected"; result_code: string };

type FinalizeResult =
  | { state: "processing" }
  | { state: "expired" }
  | { state: "succeeded"; order_id: string }
  | { state: "rejected"; result_code: string };

const allowedStoredRejectCodes = new Set<ErrorCode>([
  "NOT_FOUND",
  "CART_SELECTION_INVALID",
  "MULTIPLE_SELLERS",
  "PRODUCT_UNAVAILABLE",
  "INSUFFICIENT_STOCK",
  "PRICE_CHANGED",
  "CART_CHANGED",
  "QUOTE_EXPIRED",
  "QUOTE_INVALID",
  "ORDER_TOTAL_OUT_OF_RANGE",
]);

function mapStoredRejection(code: string): ApiError {
  if (allowedStoredRejectCodes.has(code as ErrorCode)) {
    return new ApiError(code as ErrorCode);
  }
  return new ApiError("INTERNAL_ERROR");
}

function mapSqlError(error: DatabaseTransactionError): ApiError | undefined {
  switch (error.sqlState) {
    case "P0A01":
      return new ApiError("NOT_FOUND");
    case "P0C01":
      return new ApiError("PRODUCT_UNAVAILABLE");
    case "P0C02":
      return new ApiError("FORBIDDEN");
    case "P0C03":
      return new ApiError("INSUFFICIENT_STOCK");
    case "P0V01":
      return new ApiError("CART_SELECTION_INVALID");
    case "P0V02":
      return new ApiError("MULTIPLE_SELLERS");
    case "P0V03":
      return new ApiError("ORDER_TOTAL_OUT_OF_RANGE");
    case "22023":
      return new ApiError("VALIDATION_ERROR");
    case "42501":
    case "42883":
      return new ApiError("SERVICE_UNAVAILABLE");
    default:
      return undefined;
  }
}

export function createCheckoutHandlers(
  {
    pool,
    quoteSigner,
    quota,
    retryAfterSeconds = 2,
    now = () => Date.now(),
  }: {
    pool: Parameters<typeof withActorTransaction>[0];
    quoteSigner: QuoteSigner;
    quota?: QuotaStore;
    retryAfterSeconds?: number;
    now?: () => number;
  },
) {
  async function run<T>(
    actor: Actor,
    query: (sql: TransactionQuery) => Promise<T>,
  ) {
    try {
      return await withActorTransaction(pool, actor, query);
    } catch (error) {
      if (!(error instanceof DatabaseTransactionError)) throw error;
      const mapped = mapSqlError(error);
      if (mapped) throw mapped;
      throw error;
    }
  }

  return {
    "POST /checkout/quote": async ({ actor, body }: HandlerInput) => {
      const { cart_item_ids, address_id, payment_method } = body as {
        cart_item_ids: string[];
        address_id: string;
        payment_method: PaymentMethod;
      };
      const normalizedIds = cart_item_ids.map((id) => id.toLowerCase());
      const normalizedAddr = address_id.toLowerCase();

      const [row] = await run(actor, (sql) =>
        sql<{ quote: SqlQuoteRow }[]>`
            select app.quote_checkout(
              array(select pg_catalog.jsonb_array_elements_text(${
          JSON.stringify(normalizedIds)
        }::text::jsonb)::uuid),
              ${normalizedAddr}::uuid,
              ${payment_method}::text
            ) as quote
          `);
      const quote = row.quote;
      const { quoteToken, expiresAt } = await quoteSigner.issue(
        {
          customer_id: actor.id,
          shop_id: quote.shop_id,
          address_id: normalizedAddr,
          payment_method,
          items: quote.items.map((item) => ({
            cart_item_id: item.cart_item_id,
            product_id: item.product_id,
            quantity: item.quantity,
            unit_price: item.unit_price,
          })),
          total_amount: quote.total_amount,
        },
        now(),
      );

      return {
        data: {
          shop_id: quote.shop_id,
          items: quote.items.map((item) => ({
            cart_item_id: item.cart_item_id,
            product_name: item.product_name,
            quantity: item.quantity,
            unit_price: item.unit_price,
          })),
          total_amount: quote.total_amount,
          currency: "VND",
          quote_token: quoteToken,
          expires_at: expiresAt,
        },
      };
    },

    "POST /checkout": async (
      { actor, body, idempotencyKey }: HandlerInput,
    ) => {
      if (!idempotencyKey) throw new ApiError("IDEMPOTENCY_KEY_INVALID");
      // API §12.1: 30 checkout confirm requests (including reconciliation retries) per Customer per 60s.
      await enforceQuota(quota, "checkout_confirm", actor.id, now());
      const { cart_item_ids, address_id, payment_method, quote_token } =
        body as {
          cart_item_ids: string[];
          address_id: string;
          payment_method: PaymentMethod;
          quote_token: string;
        };
      const normalizedIds = cart_item_ids.map((id) => id.toLowerCase());
      const normalizedAddr = address_id.toLowerCase();

      // Step 1: Canonical request fingerprint (works even when quote_token is expired).
      const requestHashHex = await computeCheckoutRequestHash({
        hashVersion: 1,
        cartItemIds: normalizedIds,
        addressId: normalizedAddr,
        paymentMethod: payment_method,
        quoteToken: quote_token,
      });

      // Step 2: Short coordination transaction for idempotency registration / replay.
      const [regRow] = await run(
        actor,
        (sql) =>
          sql<{ result: RegisterResult }[]>`
            select app.register_checkout(
              ${idempotencyKey}::uuid,
              pg_catalog.decode(${requestHashHex}::text, 'hex'),
              1::smallint
            ) as result
          `,
      );
      const reg = regRow.result;
      if (reg.action === "conflict") {
        throw new ApiError("IDEMPOTENCY_CONFLICT");
      }
      if (reg.action === "expired") {
        throw new ApiError("IDEMPOTENCY_KEY_EXPIRED");
      }
      if (reg.action === "succeeded") {
        return { data: { state: "succeeded", order_id: reg.order_id } };
      }
      if (reg.action === "rejected") {
        throw mapStoredRejection(reg.result_code);
      }

      // Step 3: Verify signed quote_token bindings & expiry before business transaction.
      const verifiedQuote = await quoteSigner.verify(
        quote_token,
        {
          customerId: actor.id,
          cartItemIds: normalizedIds,
          addressId: normalizedAddr,
          paymentMethod: payment_method,
        },
        now(),
      );
      const expectedShopId = verifiedQuote.status === "valid"
        ? verifiedQuote.payload.shop_id
        : null;
      const expectedItemsJson = verifiedQuote.status === "valid"
        ? JSON.stringify(verifiedQuote.payload.items)
        : null;

      // Step 4: Atomic business transaction with FOR UPDATE NOWAIT & fixed lock order.
      let outcome: FinalizeResult;
      try {
        const [finRow] = await run(
          actor,
          (sql) =>
            sql<{ result: FinalizeResult }[]>`
              select app.finalize_checkout(
                ${reg.request_id}::uuid,
                array(select pg_catalog.jsonb_array_elements_text(${
              JSON.stringify(normalizedIds)
            }::text::jsonb)::uuid),
                ${normalizedAddr}::uuid,
                ${payment_method}::text,
                ${verifiedQuote.status}::text,
                ${expectedShopId}::uuid,
                ${expectedItemsJson}::text::jsonb
              ) as result
            `,
        );
        outcome = finRow.result;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        // Uncertain commit / transient DB failure: reconcile once by idempotency key.
        try {
          const [recRow] = await run(
            actor,
            (sql) =>
              sql<{ result: FinalizeResult | null }[]>`
                select app.read_checkout_result(${idempotencyKey}::uuid) as result
              `,
          );
          if (recRow?.result?.state === "succeeded") {
            return {
              data: {
                state: "succeeded",
                order_id: recRow.result.order_id,
              },
            };
          }
        } catch {
          // Fall through to CHECKOUT_OUTCOME_UNKNOWN.
        }
        throw new ApiError("CHECKOUT_OUTCOME_UNKNOWN", retryAfterSeconds);
      }

      if (outcome.state === "processing") {
        return { processing: true as const, retryAfter: retryAfterSeconds };
      }
      if (outcome.state === "expired") {
        throw new ApiError("IDEMPOTENCY_KEY_EXPIRED");
      }
      if (outcome.state === "succeeded") {
        return { data: { state: "succeeded", order_id: outcome.order_id } };
      }
      throw mapStoredRejection(outcome.result_code);
    },
  };
}

export function createCheckoutRouter(
  {
    pool,
    authenticate,
    quoteSigner,
    quota,
    allowedOrigins,
    maxBodyBytes,
    basePath,
    retryAfterSeconds = 2,
    now = () => Date.now(),
  }: {
    pool: Parameters<typeof withActorTransaction>[0];
    authenticate: ReturnType<typeof createAuthVerifier>;
    quoteSigner: QuoteSigner;
    quota?: QuotaStore;
    allowedOrigins: readonly string[];
    maxBodyBytes: number;
    basePath?: string;
    retryAfterSeconds?: number;
    now?: () => number;
  },
) {
  return createRouter({
    surface: "private",
    authenticate,
    allowedOrigins,
    maxBodyBytes,
    basePath,
    authorize: async (actor, access) => {
      if (access !== "C") return false;
      try {
        const [result] = await withActorTransaction(
          pool,
          actor,
          (sql) =>
            sql<{ allowed: boolean }[]>`
            select app.cart_has_buyer_access() as allowed
          `,
        );
        return result?.allowed === true;
      } catch (error) {
        if (error instanceof DatabaseTransactionError) {
          const mapped = mapSqlError(error);
          if (mapped) throw mapped;
        }
        throw error;
      }
    },
    handlers: createCheckoutHandlers({
      pool,
      quoteSigner,
      quota,
      retryAfterSeconds,
      now,
    }),
  });
}
