/**
 * One manager must not be able to spend the whole club's assistant day, so the
 * in-app route keeps a per-person bucket under the club cap. These checks pin
 * the two keys apart and keep the person limit below the club limit.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../app/api/assistant/route.ts', import.meta.url), 'utf8');

test('the in-app route counts the club and the person separately', () => {
  assert.match(source, /assistant:\$\{ctx\.tenantId\}/, 'the club bucket must still exist');
  assert.match(source, /assistant:user:\$\{ctx\.tenantId\}:\$\{ctx\.user\.userId\}/, 'a per-person bucket keyed by the signed-in user');
});

test('the person limit is its own env value and sits under the club cap', () => {
  assert.match(source, /GYMOS_ASSISTANT_DAILY_LIMIT_PER_CLUB/);
  assert.match(source, /GYMOS_ASSISTANT_DAILY_LIMIT_PER_USER/);
  const club = Number((source.match(/GYMOS_ASSISTANT_DAILY_LIMIT_PER_CLUB \|\| (\d+)/) || [])[1]);
  const person = Number((source.match(/GYMOS_ASSISTANT_DAILY_LIMIT_PER_USER \|\| (\d+)/) || [])[1]);
  assert.ok(club > 0 && person > 0, 'both defaults must be positive');
  assert.ok(person < club, `the person limit (${person}) must be under the club limit (${club})`);
});

test('hitting the person limit says which limit it was, and it is not the club message', () => {
  assert.match(source, /daily cap reached for this person/);
  // The header value travels through one answer helper, so the call site carries it.
  assert.match(source, /'person'\)/, 'the person cap must be marked as the person cap');
  assert.match(source, /'club'\)/, 'the club cap must be marked as the club cap');
  assert.match(source, /headers\.set\('x-assistant-quota'/, 'the marker reaches the response header');
});
