import {test} from 'node:test';
import assert from 'node:assert/strict';
import {whatsappSendState} from '../app/lib/whatsapp-health-summary.ts';

// A health field that cannot say "I cannot see" reports health it does not have. These are the
// three states /api/health publishes, and the middle one is the reason the field exists: work is
// due and nothing has gone out for an hour, which is the state a club notices.

const base = {
  last_run_at: '2026-12-22T08:00:00.000Z',
  last_run_status: 'ok',
  last_run_source: 'cron',
  last_run_age_seconds: 60,
  last_sent: 0,
  outbox_last_sent_at: '2026-12-22T07:50:00.000Z',
  outbox_sent_24h: 3,
  pending_due: 0,
  oldest_pending_minutes: null,
  last_pull_at: '2026-12-22T08:00:30.000Z',
  pull_count_1h: 240,
  pull_age_seconds: 15,
};

test('work is due and nothing has gone out for an hour: degraded', () => {
  const twoHoursAgo = new Date(Date.now() - 2 * 3600_000).toISOString();
  assert.equal(whatsappSendState({...base, pending_due: 3, outbox_last_sent_at: twoHoursAgo}), 'degraded');
});

test('nothing is due and the probe has seen a pull: ok', () => {
  assert.equal(whatsappSendState({...base, pending_due: 0}), 'ok');
});

test('the probe has never seen a pull: unknown, not ok', () => {
  assert.equal(whatsappSendState({...base, last_pull_at: null, pull_count_1h: 0, pull_age_seconds: null}), 'unknown');
});

test('nothing has ever been sent and work is due: degraded, not unknown', () => {
  assert.equal(whatsappSendState({...base, pending_due: 1, outbox_last_sent_at: null}), 'degraded');
});
