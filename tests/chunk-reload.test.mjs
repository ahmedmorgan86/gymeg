// A deploy under an open tab must not show the owner an error card (2026-12-17): the page reloads itself
// once onto the new build, and a broken deploy must not turn that into a reload loop.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RETRY_WINDOW_MS, isChunkFailure, shouldReload} from '../app/lib/chunk-reload.ts';

const errorBoundary = readFileSync(new URL('../app/error.tsx', import.meta.url), 'utf8');
const globalBoundary = readFileSync(new URL('../app/global-error.tsx', import.meta.url), 'utf8');

test('the failures a deploy causes are recognised', () => {
  for (const message of [
    'Loading chunk 391 failed.',
    'ChunkLoadError: Loading chunk app/page failed',
    'Failed to fetch dynamically imported module: https://gymeg.com/_next/static/chunks/x.js',
    'Importing a module script failed.',
    "Unexpected token '<'",
  ]) {
    assert.equal(isChunkFailure({name: 'Error', message}), true, message);
  }
});

test('an ordinary failure is not treated as a stale chunk', () => {
  for (const message of ['Cannot read properties of undefined', 'NetworkError when attempting to fetch resource', '']) {
    assert.equal(isChunkFailure({name: 'TypeError', message}), false, message);
    assert.equal(shouldReload({error: {name: 'TypeError', message}, lastAttemptMs: null, now: 1}), false);
  }
  assert.equal(isChunkFailure(null), false);
  assert.equal(isChunkFailure(undefined), false);
});

test('a stale chunk reloads the first time', () => {
  assert.equal(shouldReload({error: {message: 'Loading chunk 3 failed'}, lastAttemptMs: null, now: 1_000}), true);
});

test('a reload that did not fix it does not loop', () => {
  const error = {message: 'ChunkLoadError: Loading chunk 3 failed'};
  assert.equal(shouldReload({error, lastAttemptMs: 1_000, now: 1_000 + RETRY_WINDOW_MS - 1}), false);
  assert.equal(shouldReload({error, lastAttemptMs: 1_000, now: 1_000 + RETRY_WINDOW_MS}), true);
});

test('both boundaries carry the recovery, and each writes the attempt stamp before reloading', () => {
  for (const [name, source] of [['error.tsx', errorBoundary], ['global-error.tsx', globalBoundary]]) {
    assert.match(source, /shouldReload\(/, `${name} must decide with the shared rule`);
    assert.match(source, /gymos\.chunk-reload-at/, `${name} must remember the attempt`);
    const stampAt = source.indexOf('setItem(RELOAD_KEY');
    const reloadAt = source.indexOf('location.reload()');
    assert.ok(stampAt > 0 && reloadAt > stampAt, `${name} must stamp the attempt before it reloads`);
  }
});
