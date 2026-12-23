import {isLang} from './lang-cookie.ts';
// Server-side language for the <html> element.
// Precedence: an English route, then an explicit ?lang= parameter, then the account's
// own language cookie, then Arabic.
//
// The cookie is only consulted on surfaces whose language follows the account, never on
// the public marketing pages: those always render in the language of their own route, so
// an English-preference account opening the Arabic home page must still get lang="ar".
const accountPaths = new Set(['/sign-in', '/clubs', '/platform', '/support-login', '/support-install', '/member', '/sign-out']);
const accountPrefixes = ['/member/', '/clubs/', '/platform/', '/support-login/', '/auth/'];
function accountSurface(pathname: string, search: string) {
  if (accountPaths.has(pathname) || accountPrefixes.some((prefix) => pathname.startsWith(prefix))) return true;
  // The club workspace is the home route with ?workspace=1.
  return pathname === '/' && new URLSearchParams(search).get('workspace') === '1';
}
// The public marketing surfaces are every route that is not an account surface. They carry the
// public palette (html[data-theme], server-rendered from the cookie); the account surfaces have their own
// club theme and must never inherit it. proxy.ts tags each request with this answer so the root
// layout can put the reader's theme on <html> in the served HTML, before the first paint.
export function publicSurface(pathname: string, search: string): boolean {
  return !accountSurface(pathname, search);
}
export function publicLanguage(pathname: string, search: string, preferred?: string | null): 'ar' | 'en' {
  if (pathname === '/en' || pathname.startsWith('/en/')) return 'en';
  const asked = new URLSearchParams(search).get('lang');
  if (asked === 'en') return 'en';
  if (asked === 'ar') return 'ar';
  if (isLang(preferred) && accountSurface(pathname, search)) return preferred;
  return 'ar';
}
