// Behaviour proof for the merged edge worker.
//
// This imports the EXACT merged file and runs it in Node with two stubs:
//   - global fetch: a controllable fake origin, so 200/206/502/503/504 can be produced on demand
//   - global caches.default: an in-memory Cache API
// Everything else (Request, Response, Headers, AbortController) is the real thing.
//
// It is NOT `wrangler dev`. A local wrangler run cannot produce these rows without
// editing PRIMARY_HOST, and editing it would mean testing a different file from the
// one that gets deployed. The stub is the smaller lie; it is labelled as a stub here
// and in the report.
const MODULE = process.argv[2] || new URL('./gymeg-failover.js', import.meta.url).href;
const worker = (await import(MODULE)).default;
console.log('module under test:', MODULE, '\n');

const RealRequest = globalThis.Request;
class Req extends RealRequest {
  constructor(input, init) { super(input, init); this.cf = init && init.cf; }
}
globalThis.Request = Req;

let originPlan = () => new Response('ok', { status: 200 });
let calls = [];
globalThis.fetch = async (req) => {
  calls.push({ url: req.url, cf: req.cf, method: req.method, range: req.headers.get('range') });
  return originPlan(req);
};

const store = new Map();
globalThis.caches = {
  default: {
    async match(key) { const hit = store.get(key.url); return hit ? hit.clone() : undefined; },
    async put(key, res) { store.set(key.url, res.clone()); },
  },
};

const env = { MIRROR_KEY: 'test-mirror-key', MAINTENANCE_PREVIEW_KEY: 'test-preview-key' };
const pending = [];
const ctx = { waitUntil: (p) => pending.push(p) };
const run = async (req) => { const res = await worker.fetch(req, env, ctx); await Promise.all(pending); return res; };

const installerHeaders = {
  'content-type': 'application/octet-stream',
  'content-disposition': 'attachment; filename="GymEG-Setup-1.1.35.exe"',
  'cache-control': 'public, max-age=300, s-maxage=3600',
};

const rows = [];
function record(name, expected, actual, pass, detail) {
  rows.push({ name, expected, actual, pass, detail });
}

// --- row 1: first installer request
store.clear(); calls = [];
originPlan = () => new Response('installer-bytes', { status: 200, headers: installerHeaders });
let r = await run(new Request('https://gymeg.com/downloads/windows', { method: 'GET' }));
let body = await r.text();
record('1. /downloads/windows first request',
  '200 + attachment + stored in cache',
  `status=${r.status} type=${r.headers.get('content-type')} disp=${r.headers.get('content-disposition')} cache=${r.headers.get('x-gymeg-cache')} origin_calls=${calls.length} stored=${store.size}`,
  r.status === 200 && (r.headers.get('content-disposition') || '').includes('attachment') && r.headers.get('x-gymeg-cache') === 'MISS' && store.size === 1,
  `body=${body} origin_cf=${JSON.stringify(calls[0] && calls[0].cf)}`);

// --- row 2: same path again, from the Worker cache, origin not called
calls = [];
originPlan = () => { throw new Error('origin must not be called'); };
r = await run(new Request('https://gymeg.com/downloads/windows', { method: 'GET' }));
body = await r.text();
record('2. /downloads/windows second request',
  'served from cache, origin not called',
  `status=${r.status} cache=${r.headers.get('x-gymeg-cache')} origin_calls=${calls.length} age=${r.headers.get('age')} body=${body}`,
  r.status === 200 && r.headers.get('x-gymeg-cache') === 'HIT' && calls.length === 0 && body === 'installer-bytes',
  `browser cache-control=${r.headers.get('cache-control')}`);

// --- row 3: Range request bypasses the cache and gets the origin's 206
calls = [];
originPlan = (req) => new Response('range-bytes', {
  status: req.headers.get('range') ? 206 : 200,
  headers: { ...installerHeaders, 'content-range': 'bytes 0-10/100' },
});
r = await run(new Request('https://gymeg.com/downloads/windows', { method: 'GET', headers: { range: 'bytes=0-4095' } }));
record('3. Range: bytes=0-4095',
  '206 passthrough, origin called',
  `status=${r.status} origin_calls=${calls.length} sent_range=${calls[0] && calls[0].range} cache_header=${r.headers.get('x-gymeg-cache')}`,
  r.status === 206 && calls.length === 1 && calls[0].range === 'bytes=0-4095',
  `content-range=${r.headers.get('content-range')}`);

// --- rows 4/5: origin 502 and 504 become the maintenance page
for (const [code, label] of [[502, '4. origin answers 502'], [504, '5. origin answers 504']]) {
  calls = [];
  originPlan = () => new Response('bad gateway', { status: code });
  r = await run(new Request('https://gymeg.com/pricing', { method: 'GET' }));
  body = await r.text();
  record(label, '503 maintenance page',
    `status=${r.status} retry-after=${r.headers.get('retry-after')} body_starts=${JSON.stringify(body.slice(0, 24))}`,
    r.status === 503 && (r.headers.get('content-type') || '').includes('text/html') && body.includes('صيانة'),
    `body_bytes=${body.length}`);
}

// --- row 6: an app 503 is passed through untouched
originPlan = () => new Response(JSON.stringify({ error: 'unavailable' }), { status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
r = await run(new Request('https://gymeg.com/api/whatever', { method: 'GET' }));
body = await r.text();
record('6. origin answers 503', '503 passed through as-is',
  `status=${r.status} type=${r.headers.get('content-type')} body=${body}`,
  r.status === 503 && (r.headers.get('content-type') || '').includes('application/json') && body.includes('unavailable'),
  `served_by=${r.headers.get('x-served-by')}`);

// --- row 7: a normal page gets the no-store policy and the cf subrequest option
calls = [];
originPlan = () => new Response('<html>pricing</html>', { status: 200, headers: { 'content-type': 'text/html', 'cache-control': 'private, no-cache' } });
r = await run(new Request('https://gymeg.com/pricing', { method: 'GET' }));
record('7. a normal page (/pricing)', 'cf cacheEverything:false + no-store + CDN-Cache-Control',
  `cache-control=${r.headers.get('cache-control')} cdn=${r.headers.get('cdn-cache-control')} cf-cdn=${r.headers.get('cloudflare-cdn-cache-control')} origin_cf=${JSON.stringify(calls[0] && calls[0].cf)}`,
  r.headers.get('cache-control') === 'no-store, must-revalidate'
    && r.headers.get('cdn-cache-control') === 'no-store'
    && r.headers.get('cloudflare-cdn-cache-control') === 'no-store'
    && calls[0] && calls[0].cf && calls[0].cf.cacheEverything === false && calls[0].cf.cacheTtl === 0,
  `served_by=${r.headers.get('x-served-by')}`);

// --- extra: a hashed asset keeps its long cache, and www redirects
calls = [];
originPlan = () => new Response('js', { status: 200, headers: { 'content-type': 'application/javascript' } });
r = await run(new Request('https://gymeg.com/_next/static/chunks/a-1234.js', { method: 'GET' }));
record('8. hashed asset (extra)', 'public, max-age=31536000, immutable',
  `cache-control=${r.headers.get('cache-control')} origin_cf=${JSON.stringify(calls[0] && calls[0].cf)}`,
  (r.headers.get('cache-control') || '').includes('immutable'), '');

// The service worker is the one asset the mirror must not pin: a year-long copy keeps the
// browser on an old build and a published fix never reaches the people running it.
for (const swPath of ['/sw.js', '/member-sw.js']) {
  r = await run(new Request('https://gymeg.com' + swPath, { method: 'GET' }));
  record('10. service worker ' + swPath, 'no-cache, must-revalidate',
    `cache-control=${r.headers.get('cache-control')}`,
    (r.headers.get('cache-control') || '').includes('no-cache'), '');
}

r = await run(new Request('https://www.gymeg.com/pricing', { method: 'GET' }));
record('9. www -> apex (extra)', '308 to https://gymeg.com/pricing',
  `status=${r.status} location=${r.headers.get('location')}`, r.status === 308 && r.headers.get('location') === 'https://gymeg.com/pricing', '');

// --- report
let pass = 0;
for (const row of rows) {
  if (row.pass) pass++;
  console.log(`${row.pass ? 'PASS' : 'FAIL'}  ${row.name}`);
  console.log(`      expected: ${row.expected}`);
  console.log(`      measured: ${row.actual}`);
  if (row.detail) console.log(`      note:     ${row.detail}`);
}
console.log(`\n${pass}/${rows.length} rows passed`);
process.exit(pass === rows.length ? 0 : 1);
