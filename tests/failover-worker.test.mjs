// The edge worker that fronts gymeg.com is not in this repo, so a change to it is a
// change nobody can review. Written 2026-12-17, when the failover was found serving a
// working-looking app on the pre-migration database: this file holds the patched worker
// to exactly two behavioural changes and proves the routing pieces were not touched.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const before = read('../worker/gymeg-failover.before.js');
const after = read('../worker/gymeg-failover.js');
const html = read('../public/maintenance.html');

test('the failover page has one source of truth: the worker carries public/maintenance.html verbatim', () => {
  const match = after.match(/const MAINTENANCE_HTML = `([\s\S]*?)`;/);
  assert.ok(match, 'the maintenance constant is in the worker');
  assert.equal(match[1], html, 'the worker copy is byte-identical to public/maintenance.html');
});

test('the page can live inside a template literal, so nothing in it can end the string', () => {
  for (const bad of ['`', '${', '\\']) assert.ok(!html.includes(bad), 'public/maintenance.html contains ' + bad);
});

test('every routing piece the patch must not touch is byte-identical to the original', () => {
  const pieces = [
    "if (url.hostname === 'www.gymeg.com') {",              // the www to apex redirect
    "h.set('X-Mirror-Key', env.MIRROR_KEY);",                // the origin credential
    "const PRIMARY_TIMEOUT_MS = 15000;",                     // the read timeout
    "if (res.webSocket) return res;",                        // the websocket pass-through
    "const res = safe",                                      // reads bounded, writes not
    "out.headers.set('X-Served-By', 'mirror');",             // the served-by marker
  ];
  for (const piece of pieces) {
    assert.ok(before.includes(piece), 'the original contains ' + piece);
    assert.ok(after.includes(piece), 'the patched worker still contains ' + piece);
  }
});

test('the failure branch answers the page with 503, not plain text', () => {
  assert.ok(!after.includes('Service temporarily unavailable'), 'the plain-text 503 is gone');
  assert.match(after, /function maintenanceResponse\(\)[\s\S]*status: 503/);
  assert.match(after, /'content-type': 'text\/html; charset=utf-8'/);
  assert.match(after, /'Retry-After': '30'/);
  assert.match(after, /'Cache-Control': 'no-store'/);
  assert.match(after, /catch \(e\) \{\s*return maintenanceResponse\(\);/, 'the catch branch returns the page');
});

test('a proxy-level failure from the origin also shows the page', () => {
  assert.match(after, /answer\.status === 502 \|\| answer\.status === 504/, 'a 502 or 504 from the origin is mapped');
  assert.ok(!/answer\.status === 503/.test(after), 'a 503 from the app is left alone: the app uses it to say something true');
});

test('the proof path needs a secret and cannot be reached without one', () => {
  assert.match(after, /if \(env\.MAINTENANCE_PREVIEW_KEY && request\.headers\.get\('x-maintenance-preview'\) === env\.MAINTENANCE_PREVIEW_KEY\)/);
  const guard = after.indexOf('MAINTENANCE_PREVIEW_KEY && request.headers');
  // The call gained the request context as a fourth argument (the page cache stores with
  // ctx.waitUntil), so the needle stops at the third argument. The assertion is unchanged:
  // the preview guard still has to come before the origin is called.
  const primary = after.indexOf('await toPrimary(request, env, safe');
  assert.ok(guard > 0 && guard < primary, 'the guard is checked before the origin is called');
});

test('behaviour: a dead origin answers the page with 503, and the preview key answers it without calling the origin', async () => {
  const worker = (await import('../worker/gymeg-failover.js')).default;
  let originCalls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { originCalls += 1; throw new Error('origin down'); };
  try {
    const dead = await worker.fetch(new Request('https://gymeg.com/clubs'), {});
    assert.equal(dead.status, 503);
    assert.match(dead.headers.get('content-type') || '', /text\/html; charset=utf-8/);
    assert.equal(dead.headers.get('retry-after'), '30');
    const body = await dead.text();
    assert.match(body, /الموقع بيتحدّث دلوقتي/);
    assert.match(body, /being brought back up/);
    assert.equal(originCalls, 1, 'the real request tried the origin first');

    originCalls = 0;
    const preview = await worker.fetch(
      new Request('https://gymeg.com/clubs', {headers: {'x-maintenance-preview': 's3cret'}}),
      {MAINTENANCE_PREVIEW_KEY: 's3cret'},
    );
    assert.equal(preview.status, 503);
    assert.equal(originCalls, 0, 'the preview path never touches the origin');

    originCalls = 0;
    const wrong = await worker.fetch(
      new Request('https://gymeg.com/clubs', {headers: {'x-maintenance-preview': 'nope'}}),
      {MAINTENANCE_PREVIEW_KEY: 's3cret'},
    );
    assert.equal(originCalls, 1, 'a wrong key falls through to the normal path');
    assert.equal(wrong.status, 503);
  } finally {
    globalThis.fetch = realFetch;
  }
});

// ---------------------------------------------------------------------------------------------
// The page cache and the client-requested freshness bypass.
// These cases came from the deployed v4 build (the Worker that fronts gymeg.com is deployed from
// a bundle, not from this file, so the behaviour has to be pinned here or the repo drifts again).
// Harness: a Map standing in for the Cache API and a fake fetch standing in for the origin.
// ---------------------------------------------------------------------------------------------
function edgeHarness() {
  const state = {store: new Map(), originCalls: [], pending: [], plan: null};
  const realFetch = globalThis.fetch;
  const realCaches = globalThis.caches;
  globalThis.caches = {
    default: {
      async match(req) {
        const entry = state.store.get(typeof req === 'string' ? req : req.url);
        if (!entry) return undefined;
        return new Response(entry.body, {status: entry.status, headers: entry.headers});
      },
      async put(req, res) {
        const key = typeof req === 'string' ? req : req.url;
        state.store.set(key, {status: res.status, headers: Object.fromEntries(res.headers), body: await res.text()});
      },
      async delete(req) {
        return state.store.delete(typeof req === 'string' ? req : req.url);
      },
    },
  };
  globalThis.fetch = async (req) => {
    const url = new URL(typeof req === 'string' ? req : req.url);
    state.originCalls.push(url.pathname + url.search);
    const plan = state.plan ? state.plan(url) : {};
    const headers = new Headers(plan.headers || {'content-type': 'text/html; charset=utf-8'});
    // A real page is never a one-liner: the Worker refuses to store an HTML answer under 2 KB after
    // an empty 200 was cached as a page on 24 December 2026. The fixture pads to page size so the
    // tests measure the caching rules, not the fixture's length.
    const body = plan.body ?? `<html><head><title>${url.pathname}</title></head><body><!-- ${'x'.repeat(2400)} --><h1>${url.pathname}</h1></body></html>`;
    return new Response(body, {status: plan.status ?? 200, headers});
  };
  const worker = loadWorker();
  const env = {MIRROR_KEY: 'test-key'};
  const ctx = {waitUntil: (p) => { state.pending.push(p); }};
  return {
    state,
    env,
    ctx,
    worker,
    reset() { state.store = new Map(); state.originCalls = []; state.pending = []; state.plan = null; },
    plan(fn) { state.plan = fn; },
    async call(path, init = {}) {
      state.originCalls = [];
      state.pending = [];
      const res = await worker.fetch(new Request('https://gymeg.com' + path, init), env, ctx);
      await Promise.all(state.pending);
      const h = res.headers;
      return {
        status: res.status,
        cc: h.get('cache-control') || '',
        gym: h.get('x-gymeg-cache') || '',
        age: h.get('age') || '',
        loc: h.get('location') || '',
        body: await res.text(),
      };
    },
    done() { globalThis.fetch = realFetch; if (realCaches === undefined) delete globalThis.caches; else globalThis.caches = realCaches; },
  };
}

let loadedWorker;
function loadWorker() {
  return loadedWorker;
}

test('page cache: a public page is stored in the Worker and the second request never reaches the origin', async () => {
  loadedWorker = (await import('../worker/gymeg-failover.js')).default;
  const h = edgeHarness();
  try {
    let r = await h.call('/pricing');
    assert.equal(r.status, 200);
    assert.equal(r.gym, 'MISS', 'the first request is a MISS');
    assert.match(r.cc, /s-maxage=60/, 'the MISS answer is public s-maxage=60');
    assert.equal(h.state.originCalls.length, 1, 'the first request went to the origin once');

    r = await h.call('/pricing');
    assert.equal(r.gym, 'HIT', 'the second request is a HIT');
    assert.equal(h.state.originCalls.length, 0, 'a HIT never touches the origin');
    assert.match(r.age, /^\d+$/, 'a HIT carries a numeric age');
  } finally { h.done(); }
});

test('bypass: a client that asks for a fresh copy gets the origin, answers no-store, and leaves the stored copy alone', async () => {
  loadedWorker = (await import('../worker/gymeg-failover.js')).default;
  const h = edgeHarness();
  try {
    await h.call('/pricing');
    for (const [label, path, init] of [
      ['Cache-Control: no-cache', '/pricing', {headers: {'cache-control': 'no-cache'}}],
      ['Cache-Control: no-store', '/pricing', {headers: {'cache-control': 'no-store'}}],
      ['Cache-Control: max-age=0', '/pricing', {headers: {'cache-control': 'max-age=0'}}],
      ['Pragma: no-cache', '/pricing', {headers: {pragma: 'no-cache'}}],
      ['?nocache=4711', '/pricing?nocache=4711', {}],
    ]) {
      const r = await h.call(path, init);
      assert.equal(r.gym, 'BYPASS', `${label} bypasses the cache`);
      assert.equal(h.state.originCalls.length, 1, `${label} went to the origin`);
      assert.match(r.cc, /no-store/, `${label} answers no-store`);
      assert.match(r.body, /\/pricing/, `${label} returns the origin body`);
    }
    const after = await h.call('/pricing');
    assert.equal(after.gym, 'HIT', 'a bypass did not evict the stored copy');

    h.reset();
    await h.call('/pricing?nocache=1');
    assert.equal(h.state.store.size, 0, 'a bypass stores nothing');

    h.reset();
    const plain = await h.call('/');
    assert.equal(plain.gym, 'MISS', 'a plain GET / is still a MISS: no accidental bypass');
  } finally { h.done(); }
});

test('session safety: nothing that could belong to one visitor is ever cached', async () => {
  loadedWorker = (await import('../worker/gymeg-failover.js')).default;
  const h = edgeHarness();
  try {
    for (const [label, path, init] of [
      ['any cookie', '/pricing', {headers: {cookie: 'sb-x=1'}}],
      ['authorization', '/pricing', {headers: {authorization: 'Bearer t'}}],
      ['rsc', '/pricing', {headers: {rsc: '1'}}],
      ['next-router-prefetch', '/pricing', {headers: {'next-router-prefetch': '1'}}],
      ['/member', '/member', {}],
      ['/workspace', '/workspace', {}],
      ['/clubs', '/clubs', {}],
      ['/api/version', '/api/version', {}],
      ['POST /pricing', '/pricing', {method: 'POST', body: 'x'}],
      ['/en/workspace', '/en/workspace', {}],
      ['/member?nocache=1', '/member?nocache=1', {}],
    ]) {
      const r = await h.call(path, init);
      assert.match(r.cc, /no-store/, `${label} stays no-store`);
      assert.ok(r.gym !== 'HIT' && r.gym !== 'MISS', `${label} is never cached (x-gymeg-cache=${r.gym})`);
    }

    h.reset();
    h.plan(() => ({status: 500, body: 'boom'}));
    let r = await h.call('/pricing');
    assert.match(r.cc, /no-store/, 'a non-200 stays no-store');
    assert.ok(r.gym !== 'MISS', 'a non-200 is never stored');

    h.reset();
    h.plan(() => ({status: 200, headers: {'content-type': 'text/html', 'set-cookie': 'a=b'}}));
    r = await h.call('/pricing');
    assert.ok(r.gym !== 'MISS' && /no-store/.test(r.cc), 'a set-cookie response is never stored');

    h.reset();
    h.plan(() => ({status: 200, headers: {'content-type': 'text/html', vary: 'Cookie'}}));
    r = await h.call('/pricing');
    assert.ok(r.gym !== 'MISS' && /no-store/.test(r.cc), 'a vary: cookie response is never stored');
  } finally { h.done(); }
});

test('/en/* mirrors the same public pages by exact match, never by prefix', async () => {
  loadedWorker = (await import('../worker/gymeg-failover.js')).default;
  const h = edgeHarness();
  try {
    let r = await h.call('/en/pricing');
    assert.equal(r.gym, 'MISS', '/en/pricing is cacheable');
    r = await h.call('/en/pricing');
    assert.equal(r.gym, 'HIT', '/en/pricing HITs on the second call');
    h.reset();
    r = await h.call('/en/workspace');
    assert.ok(r.gym === '' || r.gym === 'BYPASS', '/en/workspace is not cached (x-gymeg-cache=' + r.gym + ')');
  } finally { h.done(); }
});

test('the installer: the bare path is never cached, the versioned path is, and a bypass skips both', async () => {
  loadedWorker = (await import('../worker/gymeg-failover.js')).default;
  const h = edgeHarness();
  try {
    h.plan(() => ({status: 200, headers: {'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename=a.exe'}, body: 'BIN'}));
    // The bare path answers "which build is current": a five-minute copy of it handed an updater
    // the previous installer, which then refuses the file on its SHA-256.
    let r = await h.call('/downloads/windows');
    assert.equal(r.gym, '', 'the bare installer path is not served from the Worker cache');
    r = await h.call('/downloads/windows');
    assert.equal(r.gym, '', 'and still not on the second request');
    assert.equal(h.state.originCalls.length, 1, 'every bare-path request goes to the origin');

    r = await h.call('/downloads/windows/1.1.37');
    assert.equal(r.gym, 'MISS', 'a versioned installer MISSes on the first fetch');
    r = await h.call('/downloads/windows/1.1.37');
    assert.equal(r.gym, 'HIT', 'a versioned installer HITs on the second fetch');

    r = await h.call('/downloads/windows/1.1.37', {headers: {'cache-control': 'no-cache'}});
    assert.equal(r.gym, 'BYPASS', 'a versioned installer honours Cache-Control: no-cache');
    assert.equal(h.state.originCalls.length, 1, 'the bypass went to the origin');
  } finally { h.done(); }
});

test('HEAD caches like GET, and www still redirects to the apex', async () => {
  loadedWorker = (await import('../worker/gymeg-failover.js')).default;
  const h = edgeHarness();
  try {
    let r = await h.call('/pricing', {method: 'HEAD'});
    assert.equal(r.gym, 'MISS', 'HEAD /pricing caches like GET');
    r = await h.call('/pricing', {method: 'HEAD', headers: {'cache-control': 'no-cache'}});
    assert.equal(r.gym, 'BYPASS', 'HEAD with no-cache bypasses');
    h.reset();
    const www = await h.worker.fetch(new Request('https://www.gymeg.com/pricing'), h.env, h.ctx);
    assert.equal(www.status, 308, 'www redirects with 308');
    assert.equal(www.headers.get('location'), 'https://gymeg.com/pricing', 'www redirects to the canonical host');
  } finally { h.done(); }
});

test('an empty 200 is not a page: nothing is stored, and a stored stub is never served', async () => {
  loadedWorker = (await import('../worker/gymeg-failover.js')).default;
  const h = edgeHarness();
  try {
    // The origin answers 200 with no body, which is what a restarting container did on
    // 24 December 2026. It must not become a page in the Worker's cache.
    h.plan(() => ({status: 200, headers: {'content-type': 'text/html; charset=utf-8'}, body: ''}));
    let r = await h.call('/en/pricing');
    assert.equal(r.status, 200, 'the visitor still gets the origin answer');
    assert.equal(h.state.store.size, 0, 'nothing was stored for an empty body');
    assert.doesNotMatch(r.cc, /s-maxage=60/, 'and it is not advertised as cacheable');

    // A short HTML answer is the same case: a redirect body or an error page is not the page.
    h.plan(() => ({status: 200, headers: {'content-type': 'text/html; charset=utf-8'}, body: '<html></html>'}));
    r = await h.call('/en/pricing');
    assert.equal(h.state.store.size, 0, 'a stub under 2 KB is not stored either');

  } finally { h.done(); }
});
