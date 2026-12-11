export type PaymentMethod = "demo_cod" | "demo_paid";

export type QuotedLine = {
  cart_item_id: string;
  product_id: string;
  quantity: number;
  unit_price: string;
};

export type QuotePayload = {
  v: 1;
  customer_id: string;
  shop_id: string;
  address_id: string;
  payment_method: PaymentMethod;
  items: QuotedLine[];
  total_amount: string;
  exp: number;
};

export type QuoteVerification =
  | { status: "valid"; payload: QuotePayload }
  | { status: "expired"; payload: QuotePayload }
  | { status: "invalid" };

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const uuidRe = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const amountRe = /^(?:0|[1-9]\d{0,18})$/;

function b64urlEncode(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function b64urlDecode(value: string): Uint8Array<ArrayBuffer> {
  const bytes = Uint8Array.from(
    atob(value.replaceAll("-", "+").replaceAll("_", "/")),
    (c) => c.charCodeAt(0),
  );
  if (b64urlEncode(bytes) !== value) throw new Error("Non-canonical base64url");
  return bytes;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Computes the canonical SHA-256 request fingerprint (hash_version = 1) per API Design §7.2
 * and Database Design §9.1. Works even when quote_token is expired.
 */
export async function computeCheckoutRequestHash(input: {
  hashVersion: 1;
  cartItemIds: readonly string[];
  addressId: string;
  paymentMethod: PaymentMethod;
  quoteToken: string;
}): Promise<string> {
  const sortedIds = [...input.cartItemIds]
    .map((id) => id.toLowerCase())
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const quoteDigest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(input.quoteToken)),
  );
  const canonical = JSON.stringify([
    input.hashVersion,
    sortedIds,
    input.addressId.toLowerCase(),
    input.paymentMethod,
    toHex(quoteDigest),
  ]);
  const hashBytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(canonical)),
  );
  return toHex(hashBytes);
}

export async function createQuoteSigner(
  secret: Uint8Array<ArrayBuffer>,
  ttlSeconds = 300,
) {
  if (secret.byteLength < 32) {
    throw new Error("Invalid checkout quote signing key.");
  }
  if (
    !Number.isSafeInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > 3600
  ) {
    throw new Error("Invalid checkout quote TTL.");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    secret,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );

  return {
    async issue(
      input: Omit<QuotePayload, "v" | "exp">,
      nowMs = Date.now(),
    ): Promise<{ quoteToken: string; expiresAt: string }> {
      const exp = Math.floor(nowMs / 1000) + ttlSeconds;
      const items = [...input.items]
        .map((item) => ({
          cart_item_id: item.cart_item_id.toLowerCase(),
          product_id: item.product_id.toLowerCase(),
          quantity: item.quantity,
          unit_price: item.unit_price,
        }))
        .sort((a, b) =>
          a.cart_item_id < b.cart_item_id
            ? -1
            : a.cart_item_id > b.cart_item_id
            ? 1
            : 0
        );
      const payload: QuotePayload = {
        v: 1,
        customer_id: input.customer_id.toLowerCase(),
        shop_id: input.shop_id.toLowerCase(),
        address_id: input.address_id.toLowerCase(),
        payment_method: input.payment_method,
        items,
        total_amount: input.total_amount,
        exp,
      };
      const encoded = b64urlEncode(encoder.encode(JSON.stringify(payload)));
      const sig = new Uint8Array(
        await crypto.subtle.sign(
          "HMAC",
          key,
          encoder.encode(`checkout-quote:v1:${encoded}`),
        ),
      );
      return {
        quoteToken: `${encoded}.${b64urlEncode(sig)}`,
        expiresAt: new Date(exp * 1000).toISOString().replace(".000Z", "Z"),
      };
    },

    async verify(
      token: string,
      expected: {
        customerId: string;
        cartItemIds: readonly string[];
        addressId: string;
        paymentMethod: PaymentMethod;
      },
      nowMs = Date.now(),
    ): Promise<QuoteVerification> {
      const parts = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(token);
      if (!parts) return { status: "invalid" };
      const [, encoded, sig] = parts;
      let parsed: unknown;
      try {
        const ok = await crypto.subtle.verify(
          "HMAC",
          key,
          b64urlDecode(sig),
          encoder.encode(`checkout-quote:v1:${encoded}`),
        );
        if (!ok) return { status: "invalid" };
        parsed = JSON.parse(decoder.decode(b64urlDecode(encoded)));
      } catch {
        return { status: "invalid" };
      }

      if (typeof parsed !== "object" || parsed === null) {
        return { status: "invalid" };
      }
      const p = parsed as Partial<QuotePayload>;
      if (
        p.v !== 1 ||
        typeof p.customer_id !== "string" || !uuidRe.test(p.customer_id) ||
        typeof p.shop_id !== "string" || !uuidRe.test(p.shop_id) ||
        typeof p.address_id !== "string" || !uuidRe.test(p.address_id) ||
        (p.payment_method !== "demo_cod" && p.payment_method !== "demo_paid") ||
        typeof p.total_amount !== "string" || !amountRe.test(p.total_amount) ||
        !Number.isSafeInteger(p.exp) ||
        !Array.isArray(p.items) || p.items.length === 0
      ) {
        return { status: "invalid" };
      }

      // Bindings must match the authenticated customer and current checkout request.
      const expectedIds = [...expected.cartItemIds]
        .map((id) => id.toLowerCase())
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      if (
        p.customer_id !== expected.customerId.toLowerCase() ||
        p.address_id !== expected.addressId.toLowerCase() ||
        p.payment_method !== expected.paymentMethod ||
        p.items.length !== expectedIds.length
      ) {
        return { status: "invalid" };
      }

      for (let i = 0; i < p.items.length; i++) {
        const line = p.items[i];
        if (
          typeof line !== "object" || line === null ||
          typeof line.cart_item_id !== "string" ||
          line.cart_item_id !== expectedIds[i] ||
          typeof line.product_id !== "string" ||
          !uuidRe.test(line.product_id) ||
          typeof line.quantity !== "number" ||
          !Number.isInteger(line.quantity) || line.quantity < 1 ||
          line.quantity > 2147483647 ||
          typeof line.unit_price !== "string" || !amountRe.test(line.unit_price)
        ) {
          return { status: "invalid" };
        }
      }

      const payload = p as QuotePayload;
      const nowSeconds = Math.floor(nowMs / 1000);
      if (payload.exp <= nowSeconds) {
        return { status: "expired", payload };
      }
      return { status: "valid", payload };
    },
  };
}
