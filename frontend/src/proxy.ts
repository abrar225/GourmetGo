import { NextRequest, NextResponse } from 'next/server';

const protectedPaths: Record<string, string[]> = {
  '/vendor': ['restaurant_owner'],
  '/rider': ['delivery_partner'],
  '/admin': ['admin'],
};

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === '/' || pathname.startsWith('/login') || pathname.startsWith('/register') || pathname.startsWith('/_next')) {
    return NextResponse.next();
  }

  const matchedRole = Object.entries(protectedPaths).find(([prefix]) => pathname.startsWith(prefix));

  if (!matchedRole) {
    return NextResponse.next();
  }

  const accessToken = request.cookies.get('access_token')?.value;
  if (!accessToken) {
    const loginPath = '/login';
    return NextResponse.redirect(new URL(loginPath, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.png$).*)'],
};
