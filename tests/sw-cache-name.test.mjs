/**
 * The service worker's cache name comes from the build, and old shells are always dropped.
 *
 * A literal name ('gymos-shell-v16') keeps one shell for as long as nobody remembers to bump it.
 * On 24 December a stale shell in that fixed cache served an old bundle: section navigation did
 * nothing, and "try again" re-rendered the same dead state until the cache was cleared by hand.
 * The name now comes from the build the server is serving, and activate drops every other shell
 * whatever the preparation outcome - the old code only dropped them when preparation succeeded,
 * which is exactly the case that never runs when preparation is the thing that broke.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

test('no hand-written cache version is left in the worker', () => {
  assert.doesNotMatch(sw, /gymos-shell-v\d+/, 'a literal cache version cannot be trusted to be bumped');
  assert.match(sw, /const CACHE_PREFIX='gymos-shell-';/);
});

test('the cache name is read from the build the server serves', () => {
  assert.match(sw, /fetch\('\/api\/version',\{cache:'no-store'\}\)/, 'the name comes from /api/version');
  assert.match(sw, /CACHE_PREFIX\+id/, 'and carries the build id');
  assert.match(sw, /CACHE_PREFIX\+'install-'\+Date\.now\(\)\.toString\(36\)/, 'with a per-install fallback, never a shared literal');
});

test('activate drops every other shell, not only after a successful preparation', () => {
  const activate = sw.slice(sw.indexOf("addEventListener('activate'"), sw.indexOf("async function shell"));
  assert.match(activate, /caches\.keys\(\)/, 'it looks at every cache');
  assert.match(activate, /name\.startsWith\(CACHE_PREFIX\)&&name!==keep/, 'and deletes the other shells');
  assert.match(activate, /caches\.delete\(name\)/, 'actually deletes them');
});

test('every cache open uses the resolved name', () => {
  assert.doesNotMatch(sw, /caches\.open\(CACHE\)/, 'no call still opens the old constant');
  assert.equal((sw.match(/caches\.open\(await cacheName\(\)\)/g) || []).length, 2, 'preparation and asset reads both resolve it');
});

test('a navigation is network-first, with the cached shell only as the offline fallback', () => {
  const nav = sw.slice(sw.indexOf("event.request.mode==='navigate'"), sw.indexOf('if(asset(url))'));
  assert.ok(nav.indexOf('await fetch(event.request)') < nav.indexOf("caches.match('/?workspace=1')"), 'the network answers first');
});
