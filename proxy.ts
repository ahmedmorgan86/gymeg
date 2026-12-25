import {supportWriteBlocked} from './app/lib/support-policy';
import {servesFromStaleOrigin} from './app/lib/stale-origin';
import {publicLanguage,publicSurface} from './app/lib/public-language';
import {LANG_COOKIE} from './app/lib/lang-cookie.ts';
import {planSupabaseSessionRefresh} from './app/lib/supabase-session-refresh';
import {NextResponse,type NextRequest} from 'next/server';
import {supabaseAuthBase} from './app/lib/supabase-server-url.ts';

// Next 16 allows a single proxy entry point (Node runtime): proxy.ts. It merges the legacy
// header policy (support write-block plus robots/cache headers on the app
// surfaces) with the Supabase session-refresh boundary, which must run on
// every matched route because any page render can touch the session.
const headerPaths=new Set(['/member','/','/clubs','/platform','/platform/sales','/support-install','/support-login','/sign-in','/sign-out']);
const headerPrefixes=['/auth/','/api/'];
function headerPath(pathname:string){
  return headerPaths.has(pathname)||headerPrefixes.some((p)=>pathname.startsWith(p));
}

// Next's dev server compiles every module with eval-source-map, so a CSP without
// 'unsafe-eval' blocks the whole client bundle: the page stays server-rendered, no React
// attaches, every click is dead, and nothing obvious says why. Production builds contain no
// eval, so the exemption is development-only and never reaches a served page.
const dev=process.env.NODE_ENV!=='production';
function buildCsp(nonce:string,frameAncestors:string){
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${dev?" 'unsafe-eval'":""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    // The bundled music library is stored on Supabase and reached through the /music/defaults
    // redirect, so the media request itself lands on the storage host. Without it here the
    // browser refuses every default track with "Media load rejected by URL safety check".
    "media-src 'self' blob: data:",
    "worker-src 'self' blob:",
    // connect-src carries no `data:`, so fetch('data:...') is refused ("Failed to fetch") on every
    // page - measured 25 December 2026 in a real browser. A data URL is fine as an <img> src or a
    // font (img-src and font-src allow data:); it is not fine as a fetch/XHR target. If code needs to
    // read bytes from a data URL, decode it (atob/Buffer) instead of fetching it.
    `connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.supabase.co wss://*.supabase.co${dev?" ws: http://localhost:* http://127.0.0.1:*":""}`,
    `frame-ancestors ${frameAncestors}`,
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join('; ');
}

export async function proxy(request:NextRequest){
  // Next 16 allows one entry point, so this lives here rather than in a middleware file.
  // On the fallback host every page except health, version, static assets and the maintenance
  // page itself is answered with the maintenance page. See app/lib/stale-origin.ts for why,
  // and tests/stale-origin.test.mjs for the cases.
  if(servesFromStaleOrigin(request.nextUrl.pathname,{vercel:process.env.VERCEL,allowStale:process.env.GYMOS_ALLOW_STALE_ORIGIN})){
    const url=request.nextUrl.clone();
    url.pathname='/maintenance';
    const stale=NextResponse.rewrite(url);
    stale.headers.set('x-gymeg-stale-origin','1');
    stale.headers.set('cache-control','no-store');
    return stale;
  }

  if(supportWriteBlocked(request.method,request.nextUrl.pathname,request.cookies.has('gymos-support')))
    return NextResponse.json({error:'supportReadOnly'},{status:403,headers:{'Cache-Control':'no-store'}});

  // Writable refresh boundary for the Supabase auth backend. Server
  // Components get a read-only cookie store, so refresh rotation must
  // happen here before a page render touches the session. The Firebase
  // backend needs nothing: its session cookie is verified, never rotated.
  let plan:Awaited<ReturnType<typeof planSupabaseSessionRefresh>>|null=null;
  if(process.env.GYMOS_AUTH_BACKEND==='supabase'){
    const url=supabaseAuthBase()??undefined;
    const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if(url&&key)plan=await planSupabaseSessionRefresh({url,key,cookie:request.cookies.get('gymos_session')?.value});
  }
  // Write the rotated pair to the request as well so the downstream render
  // (RSC cookies()) reads the fresh token, and to the response so the
  // browser stores it.
  if(plan&&plan.action==='set')request.cookies.set('gymos_session',plan.value);
  const nonce=Buffer.from(crypto.randomUUID()).toString('base64');
  // The report preview frames our own export route. Everything else refuses to be framed at all,
  // and the exception is by exact path so no other response inherits it.
  const csp=buildCsp(nonce,request.nextUrl.pathname==='/api/reports/export'?"'self'":"'none'");
  const requestHeaders=new Headers(request.headers);
  requestHeaders.set('x-nonce',nonce);
  requestHeaders.set('Content-Security-Policy',csp);
  requestHeaders.set('x-gymeg-public-surface',publicSurface(request.nextUrl.pathname,request.nextUrl.search)?'1':'0');
  requestHeaders.set('x-gymeg-lang',publicLanguage(request.nextUrl.pathname,request.nextUrl.search,request.cookies.get(LANG_COOKIE)?.value));
  const response=NextResponse.next({request:{headers:requestHeaders}});
  response.headers.set('Content-Security-Policy',csp);
  // Robots policy is independent of refresh: a refreshed request to an app
  // surface still must not be indexed.
  const pathname=request.nextUrl.pathname;
  if(headerPath(pathname)&&pathname!=='/')response.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
  if(plan&&plan.action==='set'){
    response.cookies.set('gymos_session',plan.value,plan.options);
    // A session-changing response must never be stored or replayed by any
    // cache between us and the browser; this stronger policy replaces the
    // default one below.
    response.headers.set('Cache-Control','private, no-store, must-revalidate');
    response.headers.set('Pragma','no-cache');
    response.headers.set('Expires','0');
  }else if(headerPath(pathname)){
    response.headers.set('Cache-Control','private, no-store');
  }
  return response;
}

// The broad matcher is the refresh boundary's: rotation must be possible on
// any route that can read the session; the header policy self-scopes above.
// Static files (images, fonts, downloads, manuals, verification files) never read the session and
// need none of these headers. Matching them used to run this function once per asset request,
// which burned Fluid Active CPU on the free Vercel plan for no benefit.
export const config={matcher:['/((?!_next/static|_next/image|_next/webpack-hmr|favicon.ico|icons|manifest.json|.*\\.(?:png|jpe?g|webp|gif|avif|svg|ico|woff2?|ttf|otf|css|map|txt|xml|pdf|apk|exe|zip|html|webmanifest|mp3|mp4|wav)$).*)']};
