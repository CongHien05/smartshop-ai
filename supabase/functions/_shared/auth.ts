import { createClient } from "@supabase/supabase-js";

declare const actorBrand: unique symbol;
type ActorIdentity = { kind: "guest"; id: "" } | {
  kind: "authenticated";
  id: string;
  signupDisplayName?: string;
};
export type Actor = Readonly<ActorIdentity & { [actorBrand]: true }>;

const actors = new WeakSet<Actor>();
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const nilUuid = "00000000-0000-0000-0000-000000000000";

function issueActor(identity: ActorIdentity): Actor {
  const actor = Object.freeze(identity) as Actor;
  actors.add(actor);
  return actor;
}

// Use only from an explicitly public route. Private routes call requireActor.
export const guestActor = issueActor({ kind: "guest", id: "" });

export function assertTrustedActor(actor: Actor): void {
  if (!actors.has(actor)) throw new AuthenticationError();
}

export class AuthenticationError extends Error {
  constructor() {
    super("Authentication required.");
    this.name = "AuthenticationError";
  }
}

export function createAuthVerifier(
  projectRef: string,
  publishableKey: string,
  authFetch: typeof fetch = fetch,
) {
  // These values come from server configuration, never a request or JWT.
  if (
    !/^[a-z0-9]{20}$/.test(projectRef) ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)
  ) {
    throw new Error("Invalid Supabase Auth configuration.");
  }

  const projectUrl = `https://${projectRef}.supabase.co`;
  const issuer = `${projectUrl}/auth/v1`;
  const { auth } = createClient(projectUrl, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    global: {
      fetch: (input, init) => authFetch(input, { ...init, redirect: "error" }),
    },
  });

  return async function requireActor(headers: Headers): Promise<Actor> {
    const bearer = headers.get("authorization")?.match(
      /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i,
    );
    if (!bearer) throw new AuthenticationError();

    try {
      const { data, error } = await auth.getClaims(bearer[1]);
      if (error || !data) throw new AuthenticationError();

      const { claims } = data;
      const now = Math.floor(Date.now() / 1000);
      const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
      // "authenticated" is the JWT platform role. Business roles come from DB.
      if (
        claims.iss !== issuer ||
        (claims.ref !== undefined && claims.ref !== projectRef) ||
        !audiences.includes("authenticated") ||
        claims.role !== "authenticated" || claims.is_anonymous === true ||
        !Number.isSafeInteger(claims.exp) || claims.exp <= now ||
        (claims.nbf !== undefined &&
          (!Number.isSafeInteger(claims.nbf) || claims.nbf > now)) ||
        typeof claims.sub !== "string" || !uuid.test(claims.sub) ||
        claims.sub === nilUuid
      ) {
        throw new AuthenticationError();
      }
      // Auth user metadata is user-editable. Only carry a bounded display name;
      // the actor identity and authorization still come from verified claims/DB.
      const metadata = claims.user_metadata;
      const suppliedName = metadata && typeof metadata === "object"
        ? (metadata as Record<string, unknown>).display_name
        : undefined;
      const name = typeof suppliedName === "string" ? suppliedName.trim() : "";
      return issueActor({
        kind: "authenticated",
        id: claims.sub.toLowerCase(),
        ...(name.length >= 2 && name.length <= 120 &&
            !/\p{Cc}/u.test(name)
          ? { signupDisplayName: name }
          : {}),
      });
    } catch {
      // SDK errors can contain upstream response details. Do not forward them.
      throw new AuthenticationError();
    }
  };
}
