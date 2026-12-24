// The public palette is the reader's own choice, and the server has to know it before it sends
// the document: a palette applied by a client effect arrives after the first paint, so a light
// reader watches a dark page flash and then change. Two things fix that, and both live here.
//
// 1. PUBLIC_THEME_COOKIE - the client mirrors its stored choice into a cookie, so the root layout
//    can render <html data-theme> and color-scheme into the served HTML itself.
// 2. PUBLIC_THEME_BOOTSTRAP - a blocking inline script in <head>, for the case the cookie cannot
//    cover: a first visit, a cleared cookie, or a choice made in another tab. It resolves the same
//    value the client would (stored, then the system preference, then light) and sets it on <html>
//    before anything is painted.
//
// The value set is exactly the one app/public-theme-sync.tsx settles on, so the bootstrap never
// introduces a second flash of its own.
export const PUBLIC_THEME_COOKIE = 'gymos.public-theme';

export type PublicTheme = 'light' | 'dark';

export function validPublicTheme(value: unknown): value is PublicTheme {
  return value === 'light' || value === 'dark';
}

// One answer to "which theme is this page", asked by everything that needs it: the attribute on
// <html> (app/public-theme-sync.tsx) and the value the shells paint with (app/use-public-theme.ts,
// through data-color-mode). They used to resolve it separately - the attribute read the cookie, the
// hook read only localStorage and then the system preference - so on 23 December 2026 a reader whose
// cookie said dark and whose system said light got data-theme="dark" over a light card on /sign-in:
// two sources, one page. The order here is the order the bootstrap script uses, so the first paint
// and every later read agree.
export function resolvePublicTheme(): PublicTheme {
  try {
    const stored = localStorage.getItem(PUBLIC_THEME_COOKIE);
    if (validPublicTheme(stored)) return stored;
  } catch {}
  try {
    const match = document.cookie.match(new RegExp('(?:^|; )' + PUBLIC_THEME_COOKIE + '=([^;]*)'));
    const cookie = match ? decodeURIComponent(match[1]) : null;
    if (validPublicTheme(cookie)) return cookie;
  } catch {}
  // Dark is the kit's default (Ahmed's design kit v2, 23 December 2026): a reader who has not
  // chosen gets the dark palette, not whatever their operating system happens to be set to. The
  // toggle still stores an explicit choice, and that choice still wins on every later visit.
  return 'dark';
}

export const PUBLIC_THEME_BOOTSTRAP = `(function(){try{var k='${PUBLIC_THEME_COOKIE}',t=null;try{t=localStorage.getItem(k)}catch(e){}if(t!=='light'&&t!=='dark'){t=null;try{var p=document.cookie.split('; ');for(var i=0;i<p.length;i++){var kv=p[i].split('=');if(kv[0]===k){t=decodeURIComponent(kv[1]||'')}}}catch(e){}if(t!=='light'&&t!=='dark'){t=null}}if(t!=='light'&&t!=='dark'){t='dark'}var d=document.documentElement;d.setAttribute('data-theme',t);d.style.colorScheme=t}catch(e){}})();`;

// The reading size is a device preference the console already keeps in localStorage
// ('gymos.text-size' -> html[data-text-size] -> --reading-scale). Public pages, sign-in and the
// email-confirmation page never set that attribute, so a reader who raised the size in the console
// saw the default 1.0 everywhere else (measured 24 December on /auth/confirm: attribute null, size
// 28px before and after a reload with 'large' stored). This runs before the first paint so the
// page never jumps, and it only reads; an absent or unknown value means normal.
export const TEXT_SIZE_BOOTSTRAP = `(function(){try{var v=localStorage.getItem('gymos.text-size');var d=document.documentElement;d.setAttribute('data-text-size',(v==='large'||v==='extra')?v:'normal')}catch(e){}})();`;
