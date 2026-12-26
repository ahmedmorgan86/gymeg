// ---------------------------------------------------------------------------
// SOURCE OF TRUTH SNAPSHOT, pulled from Cloudflare on 2026-12-22T09:52Z.
// Account 4413f1b05d975889a8393b41327be9e5, worker script name "gymeg-failover".
// Pulled through the signed-in Cloudflare dashboard API
// (GET /api/v4/accounts/<id>/workers/scripts/gymeg-failover); the uploaded file
// inside the returned multipart body is named "worker.js".
// MERGED 2026-12-22: the live script plus the repo-only cache policy (ASSET_PATH, the
// cf subrequest option, no-store + CDN-Cache-Control on non-asset answers). The
// installer cache and the 502/504 -> maintenance-page branch are kept exactly as they
// run today. One addition made by the merge: toPrimary takes applyCachePolicy so the
// installer path keeps the origin's own Cache-Control instead of having it replaced.
// ---------------------------------------------------------------------------
// The failover page, inlined from public/maintenance.html so there is one source of
// truth. tests/failover-worker.test.mjs asserts this string still equals that file.
const MAINTENANCE_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>صيانة — GymEG</title>
<style>
  :root { color-scheme: light dark; }
  body { margin:0; min-height:100vh; display:grid; place-items:center; font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif; background:#f6f5fb; color:#1c1b22; padding:24px; }
  main { max-width: 34rem; background:#fff; border:1px solid #e6e3f0; border-radius:18px; padding:32px 28px; box-shadow:0 10px 30px rgba(28,27,34,.06); }
  .brand { font-weight:800; font-size:1.25rem; letter-spacing:-.02em; }
  .brand span { color:#7c3aed; }
  .tag { display:inline-block; margin:18px 0 10px; font-size:.8rem; font-weight:700; color:#7c3aed; background:#f1ecff; border-radius:999px; padding:4px 12px; }
  h1 { margin:0 0 12px; font-size:1.6rem; line-height:1.25; }
  p { margin:0 0 12px; line-height:1.7; color:#3a3844; }
  button { margin-top:8px; font:inherit; font-weight:700; color:#fff; background:#7c3aed; border:0; border-radius:12px; padding:12px 22px; cursor:pointer; }
  .en { margin-top:22px; padding-top:18px; border-top:1px solid #ece9f5; direction:ltr; text-align:left; }
  @media (prefers-color-scheme: dark) {
    body { background:#141218; color:#f2f0f7; }
    main { background:#1c1a22; border-color:#2b2735; }
    p { color:#c9c5d4; }
    .en { border-color:#2b2735; }
  }
</style>
</head>
<body>
<main>
  <div class="brand">Gym<span>EG</span></div>
  <p class="tag">صيانة</p>
  <h1>الموقع بيتحدّث دلوقتي</h1>
  <p>الخدمة متوقفة مؤقتًا وإحنا بنرجّعها. مفيش أي عملية اتحفظت من هنا، ومحاولة الدخول دلوقتي مش هتفتح بيانات قديمة.</p>
  <p>جرّب تحديث الصفحة بعد دقائق. لو محتاج حد دلوقتي، كلّم استقبال ناديك.</p>
  <button type="button" onclick="location.reload()">حدّث الصفحة</button>
  <div class="en">
    <p class="tag">Maintenance</p>
    <h1>GymEG is being brought back up</h1>
    <p>The service is paused while we bring it back. Nothing entered here was saved, and signing in now will not open old records.</p>
    <p>Try refreshing in a few minutes. If you need someone now, call your club reception.</p>
  </div>
</main>
</body>
</html>
`;

// What a visitor gets when the origin does not answer: the page, with a 503 so that
// crawlers and uptime checks read it as a paused service rather than a real screen.
function maintenanceResponse() {
  return new Response(MAINTENANCE_HTML, {
    status: 503,
    headers: { 'content-type': 'text/html; charset=utf-8', 'Retry-After': '30', 'Cache-Control': 'no-store' },
  });
}

// GymEG edge worker. The Oracle server is the only origin: every request goes to
// it, and there is no fallback. Until 2026-12-16 this worker kept Vercel as a
// standby, which meant that during any primary failure the app answered from a
// second deployment still pointed at the old database - reads went stale and
// writes landed somewhere the current app would never see. The owner's rule is
// that everything lives on the new database, so the fallback is gone: when the
// primary is down this worker says so instead of serving a different product.
// Changed 2026-12-16: no fallback, no /api/cron/ special case, no cron trigger
// (the schedule moved onto the box), and a websocket upgrade is passed through
// instead of rebuilt.
const PRIMARY_HOST = 'mirror2.gymeg.com';
const PRIMARY_TIMEOUT_MS = 15000;

async function withTimeout(promiseFactory, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort('timeout'), ms);
  try { return await promiseFactory(ctl.signal); } finally { clearTimeout(t); }
}
// The edge keeps a copy of an HTML page for minutes after a deploy unless the
// answer says otherwise, and a stale /pricing is a stale price on a selling page.
// Assets under /_next/static carry a content hash in their name, so they stay
// cacheable; everything that can be HTML is explicitly uncacheable.
const ASSET_PATH = /^\/_next\/static\/|\.(?:js|css|mjs|map|woff2?|ttf|otf|eot|png|jpe?g|gif|svg|webp|avif|ico|bmp|mp4|webm|mp3|wav|apk|exe|msi|zip|pdf)$/i;

function isAssetPath(pathname) {
  return ASSET_PATH.test(pathname);
}

function primaryRequest(request, env, cacheable) {
  const url = new URL(request.url);
  url.hostname = PRIMARY_HOST; url.port = '';
  const h = new Headers(request.headers);
  h.set('X-Mirror-Key', env.MIRROR_KEY);
  // cacheEverything is never set: the edge must not invent a cache entry for a
  // response the origin marked private. cacheTtl 0 keeps the subrequest itself
  // out of the cache too, so a deploy is visible on the next request.
  const cf = cacheable ? {} : { cacheEverything: false, cacheTtl: 0 };
  return new Request(url.toString(), { method: request.method, headers: h, body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body, redirect: 'manual', cf });
}
// applyCachePolicy is false only for the installer path, whose caller (cachedInstaller)
// needs the origin's own Cache-Control to decide the edge lifetime. Replacing it with
// the no-store policy below would store the installer with a zero lifetime and quietly
// turn the cache off, so that caller opts out.
async function toPrimary(request, env, safe, applyCachePolicy = true) {
  const cacheable = isAssetPath(new URL(request.url).pathname);
  // Reads are bounded so a hung origin cannot hold a page open; writes are not,
  // because aborting a write mid-flight would turn "saved, but the answer was
  // lost" into "refused" and invite a retry that duplicates it.
  const res = safe
    ? await withTimeout((signal) => fetch(primaryRequest(request, env, cacheable), { signal }), PRIMARY_TIMEOUT_MS)
    : await fetch(primaryRequest(request, env, cacheable));
  if (res.webSocket) return res; // an upgrade cannot carry our headers; the origin answer is the answer
  const out = new Response(res.body, res);
  out.headers.set('X-Served-By', 'mirror');
  if (!applyCachePolicy) return out;
  if (cacheable) {
    // A hashed file never changes under the same name: let the edge and the
    // browser keep it, and keep a stronger origin answer if there is one.
    const workerPath = new URL(request.url).pathname;
    if (workerPath === '/sw.js' || workerPath === '/member-sw.js') {
      // A pinned worker is the one asset that cannot be corrected: the browser keeps the old copy
      // and never asks again, so a published fix never reaches the people running it (26 Dec 2026).
      // The app sends no-cache for these two; the mirror must not stamp a year over it.
      out.headers.set('Cache-Control', 'no-cache, must-revalidate');
    } else {
      const origin = out.headers.get('Cache-Control') ?? '';
      if (!/immutable|max-age=\d{4,}/i.test(origin)) out.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    }
  } else {
    // HTML, JSON, API answers: nothing at the edge, nothing in the browser.
    out.headers.set('Cache-Control', 'no-store, must-revalidate');
    out.headers.set('CDN-Cache-Control', 'no-store');
    out.headers.set('Cloudflare-CDN-Cache-Control', 'no-store');
  }
  return out;
}
// The Windows installer is one 56 MB file behind one extensionless path, and the edge
// cache does not keep extensionless paths, so every download lands on the only origin
// server. Keep that single file in the Worker's own cache: the request URL is the key,
// the entry lives at most an hour, and only a real 200 attachment is ever stored.
const INSTALLER_PATH = '/downloads/windows';
const INSTALLER_VERSIONED_PREFIX = '/downloads/windows/';
// The bare path is republished under the same name when a new build ships, so it is held
// for minutes. The versioned path carries the version in its name, so a new release is a
// new cache key and an hour is safe - and not longer, because this project has rebuilt the
// same version number from a different commit before.
const INSTALLER_MAX_AGE_S = 300;
const INSTALLER_VERSIONED_MAX_AGE_S = 3600;

function installerMaxAge(pathname) {
  if (pathname === INSTALLER_PATH) return INSTALLER_MAX_AGE_S;
  if (pathname.startsWith(INSTALLER_VERSIONED_PREFIX)) return INSTALLER_VERSIONED_MAX_AGE_S;
  return null;
}

function installerCacheKey(request) {
  const url = new URL(request.url);
  return new Request(url.toString(), { method: 'GET' });
}

function isInstallerFile(res) {
  const type = (res.headers.get('content-type') || '').toLowerCase();
  const disposition = (res.headers.get('content-disposition') || '').toLowerCase();
  // An encoded copy would be handed to clients that never asked for that encoding, so
  // only the plain bytes are ever stored.
  return res.status === 200 && !res.headers.get('content-encoding')
    && type.startsWith('application/octet-stream') && disposition.includes('attachment');
}

function edgeMaxAge(cacheControl, cap) {
  const smax = String(cacheControl || '').match(/s-maxage=(\d+)/i);
  const max = String(cacheControl || '').match(/max-age=(\d+)/i);
  const wanted = Number((smax || max || [])[1] || cap);
  return Math.min(wanted || cap, cap);
}

async function cachedInstaller(request, env, ctx, maxAge) {
  const cache = caches.default;
  const key = installerCacheKey(request);
  const hit = await cache.match(key);
  if (hit) {
    const headers = new Headers(hit.headers);
    const stored = Number(headers.get('x-gymeg-stored-at') || 0);
    const browserCacheControl = headers.get('x-gymeg-browser-cc');
    if (browserCacheControl) headers.set('cache-control', browserCacheControl);
    headers.delete('x-gymeg-browser-cc');
    if (stored) headers.set('age', String(Math.max(0, Math.floor(Date.now() / 1000) - stored)));
    headers.set('x-gymeg-cache', 'HIT');
    return new Response(request.method === 'HEAD' ? null : hit.body, { status: 200, headers });
  }
  const answer = await toPrimary(request, env, true, false);
  if (request.method === 'HEAD' || !isInstallerFile(answer)) return answer;
  const origin = answer.headers;
  // What the edge keeps: the origin's own lifetime, never more than an hour.
  const edgeHeaders = new Headers(origin);
  edgeHeaders.set('cache-control', `public, max-age=${edgeMaxAge(origin.get('cache-control'), maxAge)}`);
  edgeHeaders.set('cloudflare-cdn-cache-control', `public, max-age=${maxAge}`);
  edgeHeaders.set('x-gymeg-browser-cc', origin.get('cache-control') || 'public, max-age=300');
  edgeHeaders.set('x-gymeg-stored-at', String(Math.floor(Date.now() / 1000)));
  edgeHeaders.delete('vary');
  const kept = new Response(answer.body, { status: 200, headers: edgeHeaders });
  const write = cache.put(key, kept.clone()).catch(() => {});
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(write);
  // What the browser gets: the origin's own Cache-Control, untouched.
  const clientHeaders = new Headers(origin);
  clientHeaders.set('x-gymeg-cache', 'MISS');
  return new Response(kept.body, { status: 200, headers: clientHeaders });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // One canonical host: the apex. A session cookie set on www.gymeg.com is not
    // sent to gymeg.com, so a member who landed on www looked signed out after
    // the switch to Cloudflare. 308 keeps the method and body for writes.
    if (url.hostname === 'www.gymeg.com') {
      const canonical = new URL(request.url);
      canonical.hostname = 'gymeg.com';
      return Response.redirect(canonical.toString(), 308);
    }
    // Proof path: a request carrying the preview key is answered with the failover
    // page and never touches the origin, so the page can be checked without pointing
    // production at a dead server. With no key set the branch cannot be reached.
    if (env.MAINTENANCE_PREVIEW_KEY && request.headers.get('x-maintenance-preview') === env.MAINTENANCE_PREVIEW_KEY) {
      return maintenanceResponse();
    }
    const safe = ['GET', 'HEAD'].includes(request.method);
    try {
      // One path is served from the Worker's own cache: the installer. Every other
      // request takes the same route it took before this branch existed.
      // A resumed download sends Range: it must reach the origin and get a real 206,
      // exactly as it did before this branch existed, so those requests skip the cache.
      const installerTtl = installerMaxAge(url.pathname);
      if (installerTtl !== null && ['GET', 'HEAD'].includes(request.method) && !request.headers.has('range')) {
        const cached = await cachedInstaller(request, env, ctx, installerTtl);
        if (cached.status === 502 || cached.status === 504) return maintenanceResponse();
        return cached;
      }
      const answer = await toPrimary(request, env, safe);
      // A proxy-level failure is the origin being unreachable, not the app saying
      // something: Caddy answers 502/504 when the container is not there. Those get
      // the maintenance page too, so an outage reads as one page instead of a bare
      // "bad gateway" from the edge. A 503 is left alone because the app itself uses
      // it to say something true, like a licence that is not active.
      if (answer.status === 502 || answer.status === 504) return maintenanceResponse();
      return answer;
    } catch (e) {
      return maintenanceResponse();
    }
  },
};
