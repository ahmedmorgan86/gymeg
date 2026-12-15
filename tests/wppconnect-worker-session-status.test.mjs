import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AFTER_HOLD_DELAY_MS,
  PROBE_FAILURE_THRESHOLD,
  createRestoreGuard,
  createSessionStatusTracker,
  mapWppStatus,
  nextPollDelay,
  resolveSessionProbe,
} from '../infra/wppconnect/worker/session-status.mjs';

const failedStatusCall = { statusOk: false, rawStatus: undefined };
const silentConnectionProbe = { ok: false, linked: false };

test('known WPPConnect statuses map to the app states', () => {
  assert.equal(mapWppStatus('isLogged'), 'CONNECTED');
  assert.equal(mapWppStatus('inChat'), 'CONNECTED');
  assert.equal(mapWppStatus('QRCODE'), 'WAITING_FOR_QR');
  assert.equal(mapWppStatus('CLOSED'), 'DISCONNECTED');
  assert.equal(mapWppStatus('browserClose'), 'FAILED');
  assert.equal(mapWppStatus(undefined), 'FAILED');
});

test('a status answer is believed on its own', () => {
  assert.deepEqual(resolveSessionProbe({ statusOk: true, rawStatus: 'isLogged', connectionProbe: null }), {
    status: 'CONNECTED',
    conclusive: true,
  });
  assert.deepEqual(resolveSessionProbe({ statusOk: true, rawStatus: 'CLOSED', connectionProbe: null }), {
    status: 'DISCONNECTED',
    conclusive: true,
  });
  assert.deepEqual(resolveSessionProbe({ statusOk: true, rawStatus: 'QRCODE', connectionProbe: null }), {
    status: 'WAITING_FOR_QR',
    conclusive: true,
  });
});

test('a failed status call is settled by the connection check', () => {
  assert.deepEqual(
    resolveSessionProbe({ ...failedStatusCall, connectionProbe: { ok: true, linked: true } }),
    { status: 'CONNECTED', conclusive: true },
  );
  assert.deepEqual(
    resolveSessionProbe({ ...failedStatusCall, connectionProbe: { ok: true, linked: false } }),
    { status: 'DISCONNECTED', conclusive: true },
  );
});

test('two failed calls with no answer are not a conclusion', () => {
  assert.equal(resolveSessionProbe({ ...failedStatusCall, connectionProbe: null }).conclusive, false);
  assert.equal(resolveSessionProbe({ ...failedStatusCall, connectionProbe: silentConnectionProbe }).conclusive, false);
});

test('a linked session survives one failed poll and only drops after two', () => {
  const tracker = createSessionStatusTracker();
  assert.deepEqual(tracker.observe('gym_1', { statusOk: true, rawStatus: 'isLogged' }), {
    report: true,
    status: 'CONNECTED',
  });

  assert.deepEqual(tracker.observe('gym_1', { ...failedStatusCall, connectionProbe: silentConnectionProbe }), {
    report: false,
    status: 'CONNECTED',
  });
  assert.deepEqual(tracker.observe('gym_1', { ...failedStatusCall, connectionProbe: null }), {
    report: true,
    status: 'DISCONNECTED',
  });
});

test('a cold worker does not declare a disconnect on the first failed poll', () => {
  const tracker = createSessionStatusTracker();
  assert.equal(tracker.observe('gym_2', { ...failedStatusCall, connectionProbe: null }).report, false);
  assert.deepEqual(tracker.observe('gym_2', { ...failedStatusCall, connectionProbe: null }), {
    report: true,
    status: 'DISCONNECTED',
  });
});

test('a good poll clears the failure count', () => {
  const tracker = createSessionStatusTracker();
  tracker.observe('gym_3', { statusOk: true, rawStatus: 'isLogged' });
  tracker.observe('gym_3', { ...failedStatusCall, connectionProbe: null });
  tracker.observe('gym_3', { statusOk: true, rawStatus: 'isLogged' });
  assert.equal(tracker.observe('gym_3', { ...failedStatusCall, connectionProbe: null }).report, false);
  assert.equal(PROBE_FAILURE_THRESHOLD, 2);
});

test('a QR waiting session keeps reporting so the code reaches the owner', () => {
  const tracker = createSessionStatusTracker();
  assert.deepEqual(tracker.observe('gym_4', { statusOk: true, rawStatus: 'QRCODE' }), {
    report: true,
    status: 'WAITING_FOR_QR',
  });
});

test('forgetting a session clears what it knew', () => {
  const tracker = createSessionStatusTracker();
  tracker.observe('gym_5', { statusOk: true, rawStatus: 'isLogged' });
  tracker.remove('gym_5');
  assert.equal(tracker.get('gym_5'), null);
  assert.equal(tracker.observe('gym_5', { ...failedStatusCall, connectionProbe: null }).report, false);
});

test('a restore is attempted once per window, not on every poll', () => {
  const guard = createRestoreGuard({ minIntervalMs: 60_000 });
  const start = 1_700_000_000_000;
  assert.equal(guard.claim('gym_6', start), true);
  assert.equal(guard.claim('gym_6', start + 29_000), false);
  assert.equal(guard.claim('gym_6', start + 60_000), true);
  assert.equal(guard.claim('gym_other', start + 60_500), true);
  guard.forget('gym_6');
  assert.equal(guard.claim('gym_6', start + 61_000), true);
});

test('the worker polls faster while a pairing is open', () => {
  assert.equal(nextPollDelay({ activeHandshakes: 1, pollMs: 5000, fastPollMs: 1500 }), 1500);
  assert.equal(nextPollDelay({ activeHandshakes: 0, pollMs: 5000, fastPollMs: 1500 }), 5000);
  // never poll faster than the caller's fast value, and never slower than normal
  assert.equal(nextPollDelay({ activeHandshakes: 2, pollMs: 1000, fastPollMs: 1500 }), 1000);
});

test('a session waiting for the phone-number code is waiting, not failed', () => {
  assert.equal(mapWppStatus('PHONECODE'), 'WAITING_FOR_QR');
});


test('a held pull is followed immediately, so nothing is left unlistened', () => {
  // With the long-poll on, the pull itself is the wait. Going back after a full interval
  // leaves a window where a queued reply sits until the next pull starts.
  assert.equal(nextPollDelay({ activeHandshakes: 0, pollMs: 15000, fastPollMs: 1500, heldPull: true }), AFTER_HOLD_DELAY_MS);
  // A pairing still wins: the owner is watching the screen.
  assert.equal(nextPollDelay({ activeHandshakes: 1, pollMs: 15000, fastPollMs: 1500, heldPull: true }), 1500);
  // Without a hold, the cadence is unchanged.
  assert.equal(nextPollDelay({ activeHandshakes: 0, pollMs: 15000, fastPollMs: 1500 }), 15000);
  assert.equal(nextPollDelay({ activeHandshakes: 0, pollMs: 15000, fastPollMs: 1500, heldPull: false }), 15000);
});
