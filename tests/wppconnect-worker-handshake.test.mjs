import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createHandshakes,
  DISCONNECT_GRACE_MS,
  HANDSHAKE_TIMEOUT_MS,
} from '../infra/wppconnect/worker/handshake.mjs';

test('a dead session is reported once, then ends as one failure', () => {
  const handshakes = createHandshakes();
  const started = 1_000_000;
  handshakes.start('gym_abc', { ownerId: 'club', branch: 'main' }, started);

  assert.deepEqual(handshakes.observe('gym_abc', 'DISCONNECTED', started + 5_000), {
    report: true,
    status: 'DISCONNECTED',
    drop: false,
  });
  for (let tick = 1; tick <= 2; tick += 1) {
    assert.equal(handshakes.observe('gym_abc', 'DISCONNECTED', started + 5_000 + tick * 5_000).report, false);
  }
  assert.deepEqual(handshakes.observe('gym_abc', 'DISCONNECTED', started + DISCONNECT_GRACE_MS), {
    report: true,
    status: 'FAILED',
    error: 'session_disconnected',
    drop: true,
  });
  assert.equal(handshakes.has('gym_abc'), false);
  assert.equal(handshakes.observe('gym_abc', 'DISCONNECTED', started + 600_000).report, false);
});

test('a session that connects reports once and stops being tracked', () => {
  const handshakes = createHandshakes();
  handshakes.start('gym_x', { ownerId: 'club', branch: 'main' }, 0);
  assert.equal(handshakes.observe('gym_x', 'WAITING_FOR_QR', 1_000).report, true);
  assert.equal(handshakes.observe('gym_x', 'WAITING_FOR_QR', 2_000).report, false);
  assert.deepEqual(handshakes.observe('gym_x', 'CONNECTED', 3_000), { report: true, status: 'CONNECTED', drop: true });
  assert.equal(handshakes.has('gym_x'), false);
});

test('a handshake that never finishes times out with one failure', () => {
  const handshakes = createHandshakes();
  handshakes.start('gym_y', { ownerId: 'club', branch: 'main' }, 0);
  assert.equal(handshakes.observe('gym_y', 'WAITING_FOR_QR', 1_000).report, true);
  assert.equal(handshakes.observe('gym_y', 'WAITING_FOR_QR', HANDSHAKE_TIMEOUT_MS - 1).report, false);
  assert.deepEqual(handshakes.observe('gym_y', 'WAITING_FOR_QR', HANDSHAKE_TIMEOUT_MS), {
    report: true,
    status: 'FAILED',
    error: 'handshake_timeout:WAITING_FOR_QR',
    drop: true,
  });
});

test('an error ends the attempt with one failure and no repeat', () => {
  const handshakes = createHandshakes();
  handshakes.start('gym_z', { ownerId: 'club', branch: 'main' }, 0);
  assert.deepEqual(handshakes.fail('gym_z', 'wpp_500'), { report: true, status: 'FAILED', error: 'wpp_500', drop: true });
  assert.deepEqual(handshakes.fail('gym_z', 'wpp_500'), { report: false, status: 'FAILED', drop: false });
});

test('disconnecting a tracked session stops all further reports', () => {
  const handshakes = createHandshakes();
  handshakes.start('gym_d', { ownerId: 'club', branch: 'main' }, 0);
  handshakes.remove('gym_d');
  assert.equal(handshakes.has('gym_d'), false);
  assert.equal(handshakes.observe('gym_d', 'DISCONNECTED', 5_000).report, false);
});

test('a whole day of dead-session polls writes at most two reports', () => {
  const handshakes = createHandshakes();
  handshakes.start('gym_day', { ownerId: 'club', branch: 'main' }, 0);
  let reports = 0;
  for (let ms = 5_000; ms <= 24 * 60 * 60 * 1000; ms += 5_000) {
    if (handshakes.observe('gym_day', 'DISCONNECTED', ms).report) reports += 1;
  }
  assert.equal(reports, 2);
});

test('the timeout names the state the attempt was stuck in', () => {
  const handshakes = createHandshakes();
  handshakes.start('gym_t', { ownerId: 'club', branch: 'main' }, 0);
  handshakes.observe('gym_t', 'WAITING_FOR_QR', 1_000);
  handshakes.observe('gym_t', 'CONNECTING', 90_000);
  assert.deepEqual(handshakes.observe('gym_t', 'CONNECTING', HANDSHAKE_TIMEOUT_MS), {
    report: true,
    status: 'FAILED',
    error: 'handshake_timeout:CONNECTING',
    drop: true,
  });
});

test('the worker now waits longer than the server waits for the phone', () => {
  assert.ok(HANDSHAKE_TIMEOUT_MS > 10 * 60_000);
  assert.ok(DISCONNECT_GRACE_MS >= 60_000);
});
