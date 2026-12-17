import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {resolveBuildCommit} from '../scripts/build-commit.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the commit comes from the checkout being built, not from the host environment', () => {
  assert.equal(resolveBuildCommit({gitSha: 'abc1234', env: {VERCEL_GIT_COMMIT_SHA: 'def5678'}}), 'abc1234');
  assert.equal(resolveBuildCommit({gitSha: 'abc1234\n', env: {}}), 'abc1234');
});

test('a build with no git falls back to what the host says it is building', () => {
  assert.equal(resolveBuildCommit({gitSha: '', env: {VERCEL_GIT_COMMIT_SHA: 'def5678'}}), 'def5678');
  assert.equal(resolveBuildCommit({gitSha: null, env: {VERCEL_DEPLOYMENT_ID: 'dpl_1'}}), 'dpl_1');
  assert.equal(resolveBuildCommit({env: {NEXT_DEPLOYMENT_ID: 'local-9'}}), 'local-9');
});

test('a build with neither says local rather than an empty string', () => {
  assert.equal(resolveBuildCommit({}), 'local');
  assert.equal(resolveBuildCommit({gitSha: '   ', env: {VERCEL_GIT_COMMIT_SHA: '  '}}), 'local');
});

// The invariant behind the fix: the running process reads the string baked into its own
// artefact. If the route ever goes back to reading the environment at request time, a host
// that carries an older value can report a build it is not running, which is what happened on
// the standby on 17 Dec.
test('/api/version publishes the baked build, never the request-time environment', () => {
  const route = read('app/api/version/route.ts');
  assert.ok(route.includes('BUILD_SHA'), 'the route must read the baked build stamp');
  assert.ok(!route.includes('process.env'), 'the route must not read the environment when it answers');
  assert.ok(!/VERCEL_GIT_COMMIT_SHA|VERCEL_DEPLOYMENT_ID|NEXT_DEPLOYMENT_ID/.test(route), 'no deployment variable may reach the answer');
});

test('the build stamp is baked by next.config.ts under its own name', () => {
  const config = read('next.config.ts');
  assert.ok(config.includes('resolveBuildCommit'), 'next.config.ts must resolve the commit once, at build time');
  assert.ok(/env:\{[^}]*GYMOS_BUILD_SHA:buildId/.test(config), 'the resolved commit must be inlined as GYMOS_BUILD_SHA');
  const stamp = read('app/lib/build-stamp.ts');
  const names = [...stamp.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(names)], ['GYMOS_BUILD_SHA'], 'the baked value is the only environment name the stamp reads');
  assert.ok(config.includes("from './scripts/build-commit.mjs'"), 'the resolver is the tested one, not a copy');
});
