import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionStateChanged } from '../app/lib/whatsapp-session-audit.ts';

test('a first report for a connection is always an audit change', () => {
  assert.equal(sessionStateChanged(undefined, { status: 'DISCONNECTED' }), true);
  assert.equal(sessionStateChanged(null, { status: 'CONNECTED', connected_phone: '201000000000' }), true);
});

test('repeating the same disconnected report writes no further audit row', () => {
  const row = { status: 'DISCONNECTED', last_error: null, connected_phone: null, qr_data_url: null };
  assert.equal(sessionStateChanged(row, { ...row }), false);
  assert.equal(sessionStateChanged(row, { ...row }), false);
});

test('status, error and phone changes are audit changes', () => {
  const base = { status: 'DISCONNECTED', last_error: null, connected_phone: null, qr_data_url: null };
  assert.equal(sessionStateChanged(base, { ...base, status: 'CONNECTED' }), true);
  assert.equal(sessionStateChanged(base, { ...base, last_error: 'handshake_timeout' }), true);
  assert.equal(sessionStateChanged(base, { ...base, status: 'CONNECTED', connected_phone: '201000000000' }), true);
});

test('a QR that keeps refreshing is the same state; its appearance or removal is a change', () => {
  const withQr = { status: 'WAITING_FOR_QR', last_error: null, connected_phone: null, qr_data_url: 'data:image/png;base64,AAA' };
  assert.equal(sessionStateChanged(withQr, { ...withQr, qr_data_url: 'data:image/png;base64,BBB' }), false);
  assert.equal(sessionStateChanged(withQr, { ...withQr, qr_data_url: null }), true);
  assert.equal(sessionStateChanged({ ...withQr, qr_data_url: null }, withQr), true);
});

test('an empty report never counts as a change', () => {
  assert.equal(sessionStateChanged({ status: 'CONNECTED' }, null), false);
});
