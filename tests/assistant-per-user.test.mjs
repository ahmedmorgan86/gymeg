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

test('hitting the person limit still answers, and says which limit it was', () => {
  assert.match(source, /daily cap reached for this person/);
  // 20 December: a cap used to be a bare 429, which the panel drew as the red dead-end line the
  // owner called "كله مشاكل و مش تفاعلي". The cap now returns the screen guide's answer and names
  // the limit in a header, so the member still gets help and a control.
  assert.match(source, /degradedAnswer\(parsed\.data\.message, lang, parsed\.data\.section, 'person'/);
  assert.match(source, /x-assistant-quota', reason\)/);
  assert.doesNotMatch(source, /error: 'dailyLimit'\s*\}, \{ status: 429 \}/, 'a cap must not be a bare 429');
});
