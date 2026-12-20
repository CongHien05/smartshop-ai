import { NextResponse, type NextRequest } from 'next/server';
import { executeApiV1Proxy } from '@/lib/api/bff-proxy';

type RouteCtx = { params: Promise<{ route: string[] }> };

async function handle(request: NextRequest, ctx: RouteCtx) {
  const { route } = await ctx.params;
  const outcome = await executeApiV1Proxy({
    request,
    routeSegments: route ?? [],
    cookies: {
      get: (name) => request.cookies.get(name)?.value,
    },
  });

  const response = new NextResponse(outcome.bodyText, {
    status: outcome.status,
    headers: outcome.headers,
  });

  for (const ck of outcome.setCookies) {
    response.cookies.set(ck.name, ck.value, {
      httpOnly: ck.httpOnly,
      secure: ck.secure,
      sameSite: ck.sameSite,
      path: ck.path,
      maxAge: ck.maxAge,
    });
  }

  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
