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
  const primary = after.indexOf('await toPrimary(request, env, safe)');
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
