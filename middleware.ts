import {NextResponse, type NextRequest} from 'next/server';
import {servesFromStaleOrigin} from './app/lib/stale-origin';

/**
 * On the fallback host, every page except health, version, static assets and the
 * maintenance page itself is answered with the maintenance page. See
 * app/lib/stale-origin.ts for why, and tests/stale-origin.test.mjs for the cases.
 */
export function middleware(request: NextRequest) {
  const stale = servesFromStaleOrigin(request.nextUrl.pathname, {
    vercel: process.env.VERCEL,
    allowStale: process.env.GYMOS_ALLOW_STALE_ORIGIN,
  });
  if (!stale) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = '/maintenance';
  const response = NextResponse.rewrite(url);
  response.headers.set('x-gymeg-stale-origin', '1');
  response.headers.set('cache-control', 'no-store');
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
