import { deepEqual, equal, rejects, throws } from "node:assert/strict";
import {
  assertTrustedActor,
  AuthenticationError,
  createAuthVerifier,
  guestActor,
} from "../../functions/_shared/auth.ts";
import {
  ids,
  projectRef,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";

Deno.test("T015 distinguishes explicit Guest from a missing private JWT", async () => {
  deepEqual(guestActor, { kind: "guest", id: "" });
  assertTrustedActor(guestActor);
  await rejects(() => requireActor(new Headers()), AuthenticationError);
});

Deno.test("T015 verifies separate Buyer and Seller identities using signed JWTs", async () => {
  for (const id of Object.values(ids)) {
    const actor = await requireActor(await signedHeaders({ sub: id }));
    deepEqual(actor, { kind: "authenticated", id });
    equal(Object.isFrozen(actor), true);
    assertTrustedActor(actor);
  }
  const arrayAudience = await signedHeaders({ aud: ["authenticated"] });
  equal((await requireActor(arrayAudience)).id, ids.buyerA);
});

Deno.test("T015 discards client actor fields and JWT business role metadata", async () => {
  const headers = await signedHeaders({
    user_metadata: { role: "admin", actor_id: ids.buyerB },
    app_metadata: { roles: ["admin"] },
  });
  headers.set("x-actor-id", ids.buyerB);
  headers.set("x-actor-kind", "guest");
  headers.set("x-role", "admin");
  deepEqual(await requireActor(headers), {
    kind: "authenticated",
    id: ids.buyerA,
  });
});

Deno.test("Signup name is bounded metadata, while identity and roles remain independent", async () => {
  const headers = await signedHeaders({
    user_metadata: { display_name: "  Nguyễn Minh Anh  ", role: "admin" },
  });
  deepEqual(await requireActor(headers), {
    kind: "authenticated",
    id: ids.buyerA,
    signupDisplayName: "Nguyễn Minh Anh",
  });
  for (const display_name of [" ", "a".repeat(121), "a\u0000b", 123]) {
    deepEqual(
      await requireActor(
        await signedHeaders({ user_metadata: { display_name } }),
      ),
      {
        kind: "authenticated",
        id: ids.buyerA,
      },
    );
  }
});

Deno.test("T015 rejects malformed Authorization and a forged signature", async () => {
  for (
    const authorization of [
      "Basic abc",
      "Bearer no-jwt",
      "Bearer a.b.c",
      "Bearer a.b.",
    ]
  ) {
    await rejects(
      () => requireActor(new Headers({ authorization })),
      AuthenticationError,
    );
  }
  const forged = await signedHeaders({}, true);
  await rejects(() => requireActor(forged), AuthenticationError);
});

const now = Math.floor(Date.now() / 1000);
const invalidClaims: [string, Record<string, unknown>][] = [
  ["foreign project issuer", {
    iss: "https://zyxwvutsrqponmlkjihg.supabase.co/auth/v1",
  }],
  ["foreign project claim", { ref: "zyxwvutsrqponmlkjihg" }],
  ["incorrect audience", { aud: "anon" }],
  ["missing expiry", { exp: undefined }],
  ["expired token", { exp: now - 30 }],
  ["future not-before", { nbf: now + 300 }],
  ["missing subject", { sub: undefined }],
  ["invalid subject", { sub: "admin" }],
  ["nil subject", { sub: "00000000-0000-0000-0000-000000000000" }],
  ["service token", { role: "service_role" }],
  ["anonymous Auth account", { is_anonymous: true }],
];

for (const [label, claims] of invalidClaims) {
  Deno.test(`T015 rejects ${label}`, async () => {
    const headers = await signedHeaders(claims);
    await rejects(() => requireActor(headers), AuthenticationError);
  });
}

Deno.test("T015 rejects privileged Auth key configuration", () => {
  throws(() => createAuthVerifier(projectRef, "sb_secret_fixture"), {
    message: "Invalid Supabase Auth configuration.",
  });
});
