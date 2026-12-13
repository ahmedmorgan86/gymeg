import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ALLOW,
  allowShadowRequest,
  compareResponses,
  compareWithCandidate,
  diffShapes,
  hash32,
  jsonShape,
  recordShadow,
  resetShadowStats,
  sampled,
  shadowSettings,
  shadowStats,
  shadowable,
} from '../app/lib/shadow.ts';

const on = { SHADOW_ENABLED: '1', SHADOW_ORIGIN: 'https://candidate.example.com/' };

beforeEach(() => resetShadowStats());

test('off unless SHADOW_ENABLED=1, and the origin is required', () => {
  assert.equal(shadowSettings({}).enabled, false);
  assert.equal(shadowSettings({ SHADOW_ENABLED: '1' }).enabled, true);
  assert.equal(shadowSettings(on).origin, 'https://candidate.example.com');
  assert.equal(shadowSettings(on).rate, 0.05);
  assert.equal(shadowSettings(on).maxPerMinute, 30);
  assert.deepEqual(shadowSettings(on).allow, DEFAULT_ALLOW);
  assert.deepEqual(shadowSettings({ ...on, SHADOW_ALLOW: '/api/version, /api/health' }).allow, ['/api/version', '/api/health']);
  assert.equal(shadowSettings({ ...on, SHADOW_RATE: '7' }).rate, 1);
  assert.equal(shadowSettings({ ...on, SHADOW_RATE: 'nonsense' }).rate, 0.05);
});

test('only a bare GET on an allowlisted path is shadowed', () => {
  const settings = shadowSettings(on);
  assert.equal(shadowable(settings, { method: 'GET', pathname: '/api/version', hasCredentials: false }), true);
  assert.equal(shadowable(settings, { method: 'POST', pathname: '/api/version', hasCredentials: false }), false);
  assert.equal(shadowable(settings, { method: 'PUT', pathname: '/api/version', hasCredentials: false }), false);
  assert.equal(shadowable(settings, { method: 'GET', pathname: '/api/version', hasCredentials: true }), false);
  assert.equal(shadowable(settings, { method: 'GET', pathname: '/api/workspace', hasCredentials: false }), false);
  assert.equal(shadowable(shadowSettings({}), { method: 'GET', pathname: '/api/version', hasCredentials: false }), false);
});

test('sampling is deterministic and lands near the configured rate', () => {
  assert.equal(sampled('a', 0), false);
  assert.equal(sampled('a', 1), true);
  assert.equal(sampled('a|1', 0.05), sampled('a|1', 0.05));
  let hits = 0;
  for (let index = 0; index < 4000; index += 1) if (sampled(`/api/version|${index}`, 0.05)) hits += 1;
  assert.ok(hits > 100 && hits < 320, `5% of 4000 should be 100-320, got ${hits}`);
  assert.equal(hash32(''), 0x811c9dc5);
});

test('the per-minute cap holds and resets on the next minute', () => {
  const start = 1_000_000_000_000;
  assert.equal(allowShadowRequest(start, 2), true);
  assert.equal(allowShadowRequest(start + 1000, 2), true);
  assert.equal(allowShadowRequest(start + 2000, 2), false);
  assert.equal(allowShadowRequest(start + 60_000, 2), true);
});

test('shape comparison reports a missing key, an extra key and a type change', () => {
  const live = { status: 'ready', provider: 'postgres', ownerAlerts: true };
  assert.deepEqual(diffShapes(live, { ownerAlerts: false, provider: 'firebase', status: 'ready' }), []);
  assert.deepEqual(diffShapes(live, { status: 'ready', provider: 'postgres' }), [
    { path: 'ownerAlerts', kind: 'missing' },
  ]);
  assert.deepEqual(diffShapes(live, { ...live, build: 'abc' }), [{ path: 'build', kind: 'extra' }]);
  assert.deepEqual(diffShapes({ build: 'a' }, { build: 7 }), [
    { path: 'build', kind: 'type', expected: 'string', actual: 'number' },
  ]);
  assert.deepEqual(diffShapes({ rows: [{ id: 1, name: 'x' }] }, { rows: [{ id: 2, name: 'y' }] }), []);
  assert.deepEqual(diffShapes({ rows: [{ id: 1 }] }, { rows: [{ id: '1' }] }), [
    { path: 'rows[0].id', kind: 'type', expected: 'number', actual: 'string' },
  ]);
  assert.deepEqual(diffShapes({ rows: [{ id: 1 }] }, { rows: [] }), [
    { path: 'rows', kind: 'shape', expected: '1 item(s)', actual: '0 item(s)' },
  ]);
  assert.deepEqual(diffShapes({ a: null }, { a: 'x' }), [{ path: 'a', kind: 'type', expected: 'null', actual: 'string' }]);
});

test('jsonShape is the compact view the report and the docs show', () => {
  assert.deepEqual(jsonShape({ b: 1, a: [1, 2], c: { d: true } }), { a: ['number'], b: 'number', c: { d: 'boolean' } });
  assert.deepEqual(jsonShape([]), ['empty']);
});

test('response comparison covers status, shape and json-versus-text', () => {
  const same = compareResponses(
    { status: 200, body: '{"build":"aaa"}', contentType: 'application/json' },
    { status: 200, body: '{"build":"bbb"}', contentType: 'application/json' },
  );
  assert.equal(same.match, true);
  const status = compareResponses(
    { status: 200, body: '{"build":"aaa"}', contentType: 'application/json' },
    { status: 503, body: '{"build":"aaa"}', contentType: 'application/json' },
  );
  assert.equal(status.match, false);
  assert.deepEqual(status.diffs, [{ path: 'status', kind: 'status', expected: 200, actual: 503 }]);
  const kind = compareResponses(
    { status: 200, body: '{"build":"aaa"}', contentType: 'application/json' },
    { status: 200, body: 'not json', contentType: 'text/plain' },
  );
  assert.equal(kind.match, false);
  assert.deepEqual(kind.diffs, [{ path: 'body', kind: 'type', expected: 'json', actual: 'text' }]);
});

test('an unreachable candidate is reported, never thrown', async () => {
  const result = await compareWithCandidate({
    origin: 'http://127.0.0.1:9',
    pathname: '/api/version',
    status: 200,
    body: '{"build":"aaa"}',
    contentType: 'application/json',
    timeoutMs: 400,
  });
  assert.equal(result.match, false);
  assert.ok(result.error, 'the failure is described');
});

test('the report counts matches, differences and errors per path', () => {
  recordShadow('/api/version', { match: true, candidateStatus: 200, diffs: [], ms: 12 });
  recordShadow('/api/version', { match: false, candidateStatus: 200, diffs: [{ path: 'build', kind: 'missing' }], ms: 15 });
  recordShadow('/api/health', { match: false, diffs: [], error: 'timeout', ms: 2500 });
  const stats = shadowStats(shadowSettings(on));
  assert.deepEqual(stats.totals, { compared: 3, matched: 1, mismatched: 1, errors: 1, matchRate: 0.333 });
  assert.deepEqual(stats.byPath.map((entry) => [entry.path, entry.compared]), [['/api/version', 2], ['/api/health', 1]]);
  assert.equal(stats.examples.length, 2);
  assert.equal(stats.examples[0].path, '/api/health');
});
