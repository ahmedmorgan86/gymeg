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
import vm from 'node:vm';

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

// The sweep is tested by running it, not by looking for `caches.keys()` inside a handler: a test
// that pins the shape of the code fails on a correct refactor and passes on a broken one that
// happens to keep the call in place. This one seeds the caches the browser would hold after two
// deploys, runs prune, and looks at what is left.
const worker = ({build = 'build-abc', caches: names = []} = {}) => {
  const store = new Map(names.map((name) => [name, new Map()]));
  const caches = {
    keys: async () => [...store.keys()],
    delete: async (name) => store.delete(name),
    open: async (name) => {
      if (!store.has(name)) store.set(name, new Map());
      return {put: async () => {}, match: async () => undefined};
    },
    match: async () => undefined,
  };
  const self = {location: new URL('https://gym.test'), clients: {claim: async () => {}}, skipWaiting() {}, addEventListener: () => {}};
  const fetch = async (value) => (String(value).includes('/api/version')
    ? new Response(JSON.stringify({build}), {headers: {'content-type': 'application/json'}})
    : new Response('missing', {status: 404}));
  const context = vm.createContext({self, caches, fetch, URL, Response, Set, Date, JSON});
  vm.runInContext(sw, context);
  return {context, store};
};

test('prune drops every shell cache that is not the build being served', async () => {
  const {context, store} = worker({build: 'build-abc', caches: ['gymos-shell-from-the-last-deploy', 'gymos-shell-build-abc', 'an-unrelated-cache']});
  await context.prune();
  assert.deepEqual([...store.keys()].sort(), ['an-unrelated-cache', 'gymos-shell-build-abc'], 'the previous deploy\'s shell is gone and nothing else is touched');
});

test('prune runs again on a later navigation, so a deploy does not need a new worker', async () => {
  // sw.js is byte-identical between builds, so `activate` never runs a second time. A sweep that
  // only exists in activate leaves the next deploy's predecessor behind forever.
  const {context, store} = worker({build: 'build-abc', caches: ['gymos-shell-build-abc']});
  await context.prune();
  store.set('gymos-shell-build-def', new Map());
  await context.prune();
  assert.deepEqual([...store.keys()], ['gymos-shell-build-abc']);
});

test('every cache open uses the resolved name', () => {
  assert.doesNotMatch(sw, /caches\.open\(CACHE\)/, 'no call still opens the old constant');
  assert.equal((sw.match(/caches\.open\(await cacheName\(\)\)/g) || []).length, 2, 'preparation and asset reads both resolve it');
});

test('a navigation is network-first, with the cached shell only as the offline fallback', () => {
  const nav = sw.slice(sw.indexOf("event.request.mode==='navigate'"), sw.indexOf('if(asset(url))'));
  assert.ok(nav.indexOf('await fetch(event.request)') < nav.indexOf("caches.match('/?workspace=1')"), 'the network answers first');
});
