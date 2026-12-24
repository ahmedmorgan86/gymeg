// 24 December 2026: the console came up dead - a slow /api/version, a workspace request that never
// left the browser - and the error board heard nothing, because the reporter is part of the bundle
// that had not loaded. The beacon that can see that boot is the one inline in <head>.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const layout = read('app/layout.tsx');
const beacon = read('app/lib/boot-beacon.ts');

test('the beacon is in the head, before the body and before any bundle', () => {
  const head = layout.slice(layout.indexOf('<head>'), layout.indexOf('</head>'));
  assert.match(head, /bootBeaconScript\(build\)/, 'the head carries the beacon');
  assert.ok(head.indexOf('bootBeaconScript(build)') > head.indexOf('TEXT_SIZE_BOOTSTRAP'), 'after the theme bootstrap, so the palette still lands first');
  assert.ok(layout.indexOf('bootBeaconScript(build)') < layout.indexOf('<body>'), 'and before anything that has to load');
  assert.match(head, /nonce=\{nonce\}/, 'it keeps the CSP nonce');
});

test('it reports uncaught errors and unhandled rejections, and nothing else', () => {
  assert.match(beacon, /addEventListener\('error',function\(e\)/, 'window errors');
  assert.match(beacon, /addEventListener\('unhandledrejection',function\(e\)/, 'and rejections');
  assert.match(beacon, /chrome-extension:\/\//, 'a browser extension failure is not this app failure');
  assert.match(beacon, /if\(boot\.sent\.indexOf\(key\)>=0\)return;/, 'the same failure is sent once');
});

test('the payload is the reporter shape, so the board needs no new field', () => {
  const body = beacon.slice(beacon.indexOf("fetch('/api/errors'"), beacon.indexOf('w.__gymegBootSend'));
  for (const field of ['screen', 'message', 'stack', 'kind', 'lang']) assert.ok(body.includes(field + ':'), 'sends ' + field);
  assert.doesNotMatch(body, /email|phone|member|club|owner|tenant/i, 'no user, club or tenant data');
  assert.match(body, /String\(context\+'\\n'/, 'the boot context rides in stack, which the route already stores');
});

test('the context says what a dead boot needs: build, worker, caches, and both request times', () => {
  for (const part of ["'build='+B", "' sw='", "' caches='", "ms('/api/version')", "ms('/api/workspace')"]) {
    assert.ok(beacon.includes(part), 'context carries ' + part);
  }
  assert.match(beacon, /caches\.keys\(\)\.then/, 'the cache names are read, not assumed');
  assert.match(beacon, /setTimeout\(function\(\)\{finish\(boot\.caches\|\|'pending'\);\},600\)/, 'a cache list that never answers cannot hold the beacon');
});

test('a boot that never finishes reports itself, and a boot that lands does not', () => {
  assert.match(beacon, /if\(document\.querySelector\('main'\)\)return;/, 'a server-rendered page can never be stuck on a splash');
  assert.match(beacon, /first-contentful-paint/, 'the wait is measured from first contentful paint, not from this script');
  assert.doesNotMatch(beacon, /querySelector\('\.loading-page'\)/, 'the splash element is not the test: the same bundle renders both');
  assert.match(read('app/workspace.tsx'), /if\(b\)b\.ready=true;/, 'the packet marks the boot finished');
});

test('the beacon never throws into the page, and the later reporter does not send the same failure twice', () => {
  assert.ok(beacon.includes('}catch(e){}\n})();'), 'the whole script is wrapped');
  const reporter = read('app/lib/error-reporter.ts');
  assert.match(reporter, /__gymegBoot\?: \{ sent\?: string\[\] \}/, 'the reporter reads what the beacon already sent');
  assert.match(reporter, /if \(boot\?\.sent\?\.includes\(key\)\) return;/, 'and skips it');
});

test('the build check is off the critical path and repairs a stale shell once', () => {
  const prompt = read('app/update-prompt.tsx');
  assert.match(prompt, /const first=setTimeout\(\(\)=>\{void check\(\);\},1500\);/, 'the first /api/version waits for the boot request');
  assert.doesNotMatch(prompt, /\n  void check\(\);/, 'and no longer fires at mount');
  assert.match(prompt, /reg\.update\(\)/, 'a changed build refreshes the worker');
  assert.match(prompt, /beforeReload:refreshWorker/, 'before the single reload');
  assert.match(read('app/lib/build-guard.ts'), /if\(options\.beforeReload\)/, 'the guard awaits it');
  assert.match(read('app/lib/build-guard.ts'), /store\.setItem\(BUILD_RELOAD_KEY,live\)/, 'and still stamps the build, so a broken build cannot loop');
});
