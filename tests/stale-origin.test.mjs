// The fallback origin must never render the app against a database that stopped
// receiving writes. Written 2026-12-17, after the two origins were found serving
// different databases: gymeg.com's box Postgres and Vercel's pre-migration copy,
// seven hours apart, with the member code sent at 00:16 visible on one and not the
// other. A customer checking a member in against Tuesday's data is the failure this
// file exists to prevent.
import {test} from 'node:test';
import assert from 'node:assert/strict';

const {isStaleOrigin, servesFromStaleOrigin} = await import('../app/lib/stale-origin.ts');

const vercel = {vercel: '1'};

test('the live origin is never treated as stale', () => {
  assert.equal(isStaleOrigin({}), false);
  assert.equal(servesFromStaleOrigin('/clubs', {}), false);
  assert.equal(servesFromStaleOrigin('/member', {vercel: '0'}), false);
});

test('on the fallback host the app routes are the maintenance page', () => {
  for (const path of ['/', '/clubs', '/member', '/sign-in', '/?workspace=1', '/api/workspace', '/member/messages']) {
    assert.equal(servesFromStaleOrigin(path, vercel), true, path + ' must not render the app on the fallback host');
  }
});

test('health, version, assets and the maintenance page itself still answer on the fallback host', () => {
  for (const path of ['/api/health', '/api/version', '/maintenance', '/_next/static/chunk.js', '/icons/brand.svg', '/downloads/windows', '/sw.js']) {
    assert.equal(servesFromStaleOrigin(path, vercel), false, path + ' must stay reachable so monitoring and downloads work');
  }
});

test('the deliberate override exists and is the only way to render the app there', () => {
  assert.equal(isStaleOrigin({vercel: '1', allowStale: '1'}), false);
  assert.equal(servesFromStaleOrigin('/clubs', {vercel: '1', allowStale: '1'}), false);
});
