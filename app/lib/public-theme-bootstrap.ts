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

export const PUBLIC_THEME_BOOTSTRAP = `(function(){try{var k='${PUBLIC_THEME_COOKIE}',t=null;try{t=localStorage.getItem(k)}catch(e){}if(t!=='light'&&t!=='dark'){t=null;try{var p=document.cookie.split('; ');for(var i=0;i<p.length;i++){var kv=p[i].split('=');if(kv[0]===k){t=decodeURIComponent(kv[1]||'')}}}catch(e){}if(t!=='light'&&t!=='dark'){t=null}}if(t!=='light'&&t!=='dark'){var m=null;try{m=window.matchMedia('(prefers-color-scheme: light)')}catch(e){}t=m?(m.matches?'light':'dark'):'light'}var d=document.documentElement;d.setAttribute('data-theme',t);d.style.colorScheme=t}catch(e){}})();`;
