import { strictEqual } from "node:assert";

Deno.test("Foundation includes the Supabase JSONC configuration", async () => {
  const config = new URL("../../config.jsonc", import.meta.url);
  strictEqual((await Deno.stat(config)).isFile, true);
});
