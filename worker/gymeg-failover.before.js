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
function primaryRequest(request, env) {
  const url = new URL(request.url);
  url.hostname = PRIMARY_HOST; url.port = '';
  const h = new Headers(request.headers);
  h.set('X-Mirror-Key', env.MIRROR_KEY);
  return new Request(url.toString(), { method: request.method, headers: h, body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body, redirect: 'manual' });
}
async function toPrimary(request, env, safe) {
  // Reads are bounded so a hung origin cannot hold a page open; writes are not,
  // because aborting a write mid-flight would turn "saved, but the answer was
  // lost" into "refused" and invite a retry that duplicates it.
  const res = safe
    ? await withTimeout((signal) => fetch(primaryRequest(request, env), { signal }), PRIMARY_TIMEOUT_MS)
    : await fetch(primaryRequest(request, env));
  if (res.webSocket) return res; // an upgrade cannot carry our headers; the origin answer is the answer
  const out = new Response(res.body, res);
  out.headers.set('X-Served-By', 'mirror');
  out.headers.set('Cache-Control', out.headers.get('Cache-Control') || 'no-store');
  return out;
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // One canonical host: the apex. A session cookie set on www.gymeg.com is not
    // sent to gymeg.com, so a member who landed on www looked signed out after
    // the switch to Cloudflare. 308 keeps the method and body for writes.
    if (url.hostname === 'www.gymeg.com') {
      const canonical = new URL(request.url);
      canonical.hostname = 'gymeg.com';
      return Response.redirect(canonical.toString(), 308);
    }
    const safe = ['GET', 'HEAD'].includes(request.method);
    try {
      return await toPrimary(request, env, safe);
    } catch (e) {
      return new Response('Service temporarily unavailable', { status: 503, headers: { 'Retry-After': '30', 'Cache-Control': 'no-store' } });
    }
  },
};
