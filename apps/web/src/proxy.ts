import { NextResponse, type NextRequest } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  buildCsrfCookieSpec,
  generateCsrfToken,
  isSecureRequest,
} from '@/lib/auth/cookie-config';

const PROTECTED_PATH_PREFIXES = [
  '/tai-khoan',
  '/gio-hang',
  '/dia-chi',
  '/thanh-toan',
  '/don-hang',
  '/dang-ky-seller',
  '/ai',
  '/seller',
  '/admin',
];

function isProtectedNavigationPath(pathname: string): boolean {
  // Lưu ý: /ai-lab là trang công bố nghiên cứu công khai theo DELIVERY-MATRICES (J16: không cần phiên)
  if (pathname === '/ai-lab' || pathname.startsWith('/ai-lab/')) {
    return false;
  }
  return PROTECTED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const secure = isSecureRequest(request.url);
  const existingCsrf = request.cookies.get(CSRF_TOKEN_COOKIE)?.value;

  const hasAuthCookie = Boolean(
    request.cookies.get(ACCESS_TOKEN_COOKIE)?.value ||
      request.cookies.get(REFRESH_TOKEN_COOKIE)?.value
  );

  if (request.method === 'GET' && isProtectedNavigationPath(pathname) && !hasAuthCookie) {
    const loginUrl = new URL('/dang-nhap', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    const redirectRes = NextResponse.redirect(loginUrl);
    if (!existingCsrf || existingCsrf.length < 32) {
      const ck = buildCsrfCookieSpec(generateCsrfToken(), secure);
      redirectRes.cookies.set(ck.name, ck.value, {
        httpOnly: ck.httpOnly,
        secure: ck.secure,
        sameSite: ck.sameSite,
        path: ck.path,
        maxAge: ck.maxAge,
      });
    }
    return redirectRes;
  }

  const response = NextResponse.next();
  if (!existingCsrf || existingCsrf.length < 32) {
    const ck = buildCsrfCookieSpec(generateCsrfToken(), secure);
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

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/).*)',
  ],
};
