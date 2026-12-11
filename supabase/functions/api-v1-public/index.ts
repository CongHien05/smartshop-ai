import {
  createFailClosedHandler,
  loadPublicGatewayFromEnv,
} from "../_shared/gateway.ts";

let cachedHandler:
  | Promise<(request: Request) => Promise<Response> | Response>
  | null = null;

function getHandler() {
  cachedHandler ??= loadPublicGatewayFromEnv().catch(() =>
    createFailClosedHandler()
  );
  return cachedHandler;
}

Deno.serve(async (request: Request) => {
  const handler = await getHandler();
  return await handler(request);
});
