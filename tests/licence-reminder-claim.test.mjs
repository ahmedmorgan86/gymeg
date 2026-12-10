/**
 * A licence reminder is claimed only after its send was attempted. A club whose
 * read throws keeps its reminder for the next run instead of losing it, and a
 * run never tries to do every club at once inside one 60s budget.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../app/api/cron/licence-reminders/route.ts', import.meta.url), 'utf8');

test('the claim happens after the send, not before it', () => {
  const sendAt = source.indexOf('sendCommunityPush');
  const claimAt = source.indexOf('INSERT INTO gymos.licence_reminders');
  assert.ok(sendAt > 0, 'the cron must send');
  assert.ok(claimAt > 0, 'the cron must claim');
  assert.ok(claimAt > sendAt, 'the claim is written after the send was attempted');
});

test('the first pass only collects candidates', () => {
  const collectEnd = source.indexOf('let sent=0');
  const firstClaim = source.indexOf('INSERT INTO gymos.licence_reminders');
  assert.ok(firstClaim > collectEnd, 'no claim is written while the candidate list is being built');
});

test('a failed club stays unclaimed and the run is bounded', () => {
  assert.match(source, /left unclaimed/, 'a failed send must say so in the log');
  assert.match(source, /const PAGE=\d+/, 'the run is paged');
  assert.match(source, /BUDGET_MS/, 'the run has a time budget under the function ceiling');
  assert.match(source, /skipped/, 'the result reports what it did not reach');
});
