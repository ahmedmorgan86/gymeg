/**
 * A counter-store outage and a reached daily cap are two different answers.
 * These tests pin the distinction for both assistant routes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { quotaOutcome } from '../app/lib/assistant-quota.ts';

test('an allowed decision is simply ok', () => {
  assert.deepEqual(quotaOutcome({ allowed: true, retryAfter: 0 }), { state: 'ok' });
});

test('a reached cap is a limit, never an outage', () => {
  assert.deepEqual(quotaOutcome({ allowed: false, retryAfter: 3600 }), { state: 'limit', retryAfter: 3600 });
});

test('a store outage is its own state, with a usable retry delay', () => {
  assert.deepEqual(quotaOutcome({ allowed: false, retryAfter: 30, outage: true }), { state: 'outage', retryAfter: 30 });
  assert.deepEqual(quotaOutcome({ allowed: false, retryAfter: 0, outage: true }), { state: 'outage', retryAfter: 1 });
});

test('both assistant routes read the decision through this one helper', async () => {
  const { readFileSync } = await import('node:fs');
  for (const file of ['app/api/assistant/route.ts', 'app/api/public-assistant/route.ts']) {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.match(source, /quotaOutcome\(quota\)/, `${file} must not read quota.allowed directly`);
    assert.ok(!source.includes('if (!quota.allowed)'), `${file} still branches on quota.allowed`);
    assert.match(source, /\[assistant\]|\[public-assistant\]/, `${file} must log which path fired`);
  }
});
