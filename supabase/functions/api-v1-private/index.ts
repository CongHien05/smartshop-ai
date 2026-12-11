import {
  createFailClosedHandler,
  loadPrivateGatewayFromEnv,
} from "../_shared/gateway.ts";

let cachedHandler:
  | Promise<(request: Request) => Promise<Response> | Response>
  | null = null;

function getHandler() {
  cachedHandler ??= loadPrivateGatewayFromEnv().catch(() =>
    createFailClosedHandler()
  );
  return cachedHandler;
}

Deno.serve(async (request: Request) => {
  const handler = await getHandler();
  return await handler(request);
});
