// A deploy under an open tab, and the boundary React reported as #419 on `/` (22 December 2026):
// a tab that is served one build must not keep asking for another. It loads the live build once,
// and a failed, blocked or cached answer never turns that into a reload loop.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  BUILD_RELOAD_KEY,
  isBuildFailure,
  reloadIfBuildChanged,
  shouldReloadForBuild,
} from '../app/lib/build-guard.ts';

const layout = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8');
const prompt = readFileSync(new URL('../app/update-prompt.tsx', import.meta.url), 'utf8');
const reporter = readFileSync(new URL('../app/lib/error-reporter.ts', import.meta.url), 'utf8');
const versionRoute = readFileSync(new URL('../app/api/version/route.ts', import.meta.url), 'utf8');

const memory = () => {
  const map = new Map();
  return {getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, value)};
};

test('the failures a changed build produces are recognised', () => {
  for (const message of [
    'Minified React error #419; visit https://react.dev/errors/419 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.',
    'Minified React error #418; visit https://react.dev/errors/418 for the full message',
    "Hydration failed because the server rendered HTML didn't match the client.",
    'The server could not finish this Suspense boundary, so the client rendered it.',
    'Loading chunk 391 failed.',
    'Failed to fetch dynamically imported module: https://gymeg.com/_next/static/chunks/x.js',
  ]) {
    assert.equal(isBuildFailure(message), true, message);
  }
});

test('an ordinary failure is not a build failure', () => {
  for (const message of [
    'Cannot read properties of undefined',
    'NetworkError when attempting to fetch resource',
    'Failed to execute showPicker on HTMLInputElement',
    '',
  ]) {
    assert.equal(isBuildFailure(message), false, message);
  }
  assert.equal(isBuildFailure(null), false);
  assert.equal(isBuildFailure(undefined), false);
});

test('a tab on another build is reloaded', () => {
  assert.equal(shouldReloadForBuild({served: 'aaaa1111', live: 'bbbb2222', lastReloaded: null}), true);
});

test('the same build never reloads', () => {
  assert.equal(shouldReloadForBuild({served: 'aaaa1111', live: 'aaaa1111', lastReloaded: null}), false);
});

test('an unknown build never reloads, in either direction', () => {
  for (const input of [
    {served: '', live: 'bbbb2222', lastReloaded: null},
    {served: null, live: 'bbbb2222', lastReloaded: null},
    {served: 'aaaa1111', live: '', lastReloaded: null},
    {served: 'aaaa1111', live: null, lastReloaded: null},
    {served: undefined, live: undefined, lastReloaded: undefined},
  ]) {
    assert.equal(shouldReloadForBuild(input), false, JSON.stringify(input));
  }
});

test('a second reload for the same build is refused, and a newer build is not', () => {
  assert.equal(shouldReloadForBuild({served: 'aaaa1111', live: 'bbbb2222', lastReloaded: 'bbbb2222'}), false);
  assert.equal(shouldReloadForBuild({served: 'aaaa1111', live: 'cccc3333', lastReloaded: 'bbbb2222'}), true);
});

test('the reload is recorded before it happens, so a build that stays broken cannot loop', async () => {
  const store = memory();
  let reloads = 0;
  const first = await reloadIfBuildChanged('aaaa1111', {live: 'bbbb2222', store, reload: () => reloads++});
  assert.deepEqual(first, {status: 'reloaded', live: 'bbbb2222'});
  assert.equal(reloads, 1);
  assert.equal(store.getItem(BUILD_RELOAD_KEY), 'bbbb2222');
  const second = await reloadIfBuildChanged('aaaa1111', {live: 'bbbb2222', store, reload: () => reloads++});
  assert.equal(second.status, 'already');
  assert.equal(reloads, 1);
});

test('a failed or empty read of the live build never reloads', async () => {
  const store = memory();
  let reloads = 0;
  assert.equal((await reloadIfBuildChanged('aaaa1111', {live: null, store, reload: () => reloads++})).status, 'unknown');
  assert.equal((await reloadIfBuildChanged('aaaa1111', {readLive: async () => null, store, reload: () => reloads++})).status, 'unknown');
  assert.equal((await reloadIfBuildChanged('aaaa1111', {readLive: async () => '', store, reload: () => reloads++})).status, 'unknown');
  assert.equal(reloads, 0);
  assert.equal(store.getItem(BUILD_RELOAD_KEY), null);
});

test('no storage means no reload: the guard never guesses', async () => {
  let reloads = 0;
  const result = await reloadIfBuildChanged('aaaa1111', {live: 'bbbb2222', store: null, reload: () => reloads++});
  assert.equal(result.status, 'unknown');
  assert.equal(reloads, 0);
});

test('a matching build reports same, not already', async () => {
  const store = memory();
  const result = await reloadIfBuildChanged('aaaa1111', {live: 'aaaa1111', store, reload: () => {}});
  assert.deepEqual(result, {status: 'same', live: 'aaaa1111'});
});

test('the document carries the build the server serves, and the reporter sends it with each failure', () => {
  assert.match(layout, /servedBuild\(\)/, 'the layout must stamp the document with the served build');
  assert.match(layout, /<UpdatePrompt servedBuild=\{build\}\/>/);
  assert.match(layout, /<ErrorReporter servedBuild=\{build\}\/>/);
  assert.match(versionRoute, /servedBuild\(\)/, '/api/version and the document must publish the same value');
  assert.match(prompt, /reloadIfBuildChanged\(/, 'the first comparison must be able to reload');
  assert.match(reporter, /clientBuild=\$\{clientBuild\}/, 'the build that served the document travels with the failure');
  assert.match(reporter, /isBuildFailure\(body\)/, 'a build failure asks the guard before anything else');
});
