import { ApiError } from "./http.ts";

export type CatalogPosition = readonly [sortValue: string, id: string];
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function encode(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decode(value: string): Uint8Array<ArrayBuffer> {
  const bytes = Uint8Array.from(
    atob(value.replaceAll("-", "+").replaceAll("_", "/")),
    (char) => char.charCodeAt(0),
  );
  if (encode(bytes) !== value) throw new ApiError("VALIDATION_ERROR");
  return bytes;
}

export async function createCatalogCursor(secret: Uint8Array<ArrayBuffer>) {
  if (secret.byteLength < 32) throw new Error("Invalid catalog cursor key.");
  const key = await crypto.subtle.importKey(
    "raw",
    secret,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );

  const signedValue = (scope: string, payload: string) =>
    encoder.encode(JSON.stringify([scope, payload]));

  return {
    async issue(scope: string, position: CatalogPosition): Promise<string> {
      const payload = encode(encoder.encode(JSON.stringify(position)));
      const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        signedValue(scope, payload),
      );
      return `${payload}.${encode(new Uint8Array(signature))}`;
    },
    async read(
      scope: string,
      cursor: string | undefined,
    ): Promise<CatalogPosition | null> {
      if (cursor === undefined) return null;
      const parts = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(cursor);
      if (!parts) throw new ApiError("VALIDATION_ERROR");
      const [, payload, signature] = parts;
      try {
        if (
          !await crypto.subtle.verify(
            "HMAC",
            key,
            decode(signature),
            signedValue(scope, payload),
          )
        ) {
          throw new ApiError("VALIDATION_ERROR");
        }
        // Verify the signature before parsing the position emitted by issue().
        return JSON.parse(decoder.decode(decode(payload))) as CatalogPosition;
      } catch {
        throw new ApiError("VALIDATION_ERROR");
      }
    },
  };
}
