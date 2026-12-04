import { equal } from "node:assert/strict";
import { createAuthVerifier } from "../../functions/_shared/auth.ts";

export const projectRef = "abcdefghijklmnopqrst";
const projectUrl = `https://${projectRef}.supabase.co`;
const encode = (data: Uint8Array) =>
  btoa(String.fromCharCode(...data)).replaceAll("+", "-").replaceAll("/", "_")
    .replace(/=+$/, "");
const jsonPart = (data: unknown) =>
  encode(new TextEncoder().encode(JSON.stringify(data)));
const algorithm = { name: "ECDSA", namedCurve: "P-256" };
const signingKey = await crypto.subtle.generateKey(algorithm, true, [
  "sign",
  "verify",
]);
const otherKey = await crypto.subtle.generateKey(algorithm, false, [
  "sign",
  "verify",
]);
const publicKey = await crypto.subtle.exportKey("jwk", signingKey.publicKey);
const header = { alg: "ES256", kid: "local-signing-key", typ: "JWT" };

export const ids = {
  buyerA: "10000000-0000-4000-8000-000000000001",
  buyerB: "10000000-0000-4000-8000-000000000002",
  sellerA: "20000000-0000-4000-8000-000000000001",
  sellerB: "20000000-0000-4000-8000-000000000002",
  admin: "30000000-0000-4000-8000-000000000001",
};

export const requireActor = createAuthVerifier(
  projectRef,
  "sb_publishable_sprint1_fixture",
  (input) => {
    equal(String(input), `${projectUrl}/auth/v1/.well-known/jwks.json`);
    return Promise.resolve(
      Response.json({ keys: [{ ...publicKey, ...header }] }),
    );
  },
);

export async function signedHeaders(
  overrides: Record<string, unknown> = {},
  wrongKey = false,
): Promise<Headers> {
  const claims = {
    iss: `${projectUrl}/auth/v1`,
    aud: "authenticated",
    role: "authenticated",
    sub: ids.buyerA,
    exp: Math.floor(Date.now() / 1000) + 300,
    ...overrides,
  };
  const payload = `${jsonPart(header)}.${jsonPart(claims)}`;
  const signature = await crypto.subtle.sign(
    { name: algorithm.name, hash: "SHA-256" },
    (wrongKey ? otherKey : signingKey).privateKey,
    new TextEncoder().encode(payload),
  );
  return new Headers({
    authorization: `Bearer ${payload}.${encode(new Uint8Array(signature))}`,
  });
}
