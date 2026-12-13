import {test} from 'node:test';
import assert from 'node:assert/strict';
import {effectiveSeenAt, latestStaffAt, nextSeenAt, unreadStaffCount} from '../app/lib/member-unread.ts';

const staff = (at, id = at) => ({id, text: 'x', side: 'staff', at});
const mine = (at, id = at) => ({id, text: 'x', side: 'member', at});
const thread = [staff('2026-03-15T09:00:00.000Z', 'a'), mine('2026-03-15T09:30:00.000Z'), staff('2026-03-15T10:00:00.000Z', 'b')];

test('the newest staff message is the marker candidate, member replies are not', () => {
  assert.equal(latestStaffAt(thread), '2026-03-15T10:00:00.000Z');
  assert.equal(latestStaffAt([mine('2026-03-15T11:00:00.000Z')]), '');
  assert.equal(latestStaffAt([]), '');
});

test('a device that has never read counts every staff message', () => {
  assert.equal(unreadStaffCount(thread, ''), 2);
});

test('a device with an old marker counts only what came after it', () => {
  assert.equal(unreadStaffCount(thread, '2026-03-15T09:00:00.000Z'), 1);
  assert.equal(unreadStaffCount(thread, '2026-03-15T08:00:00.000Z'), 2);
  assert.equal(unreadStaffCount(thread, '2026-03-15T10:00:00.000Z'), 0);
});

test('a message that arrived while the app was closed is still unread on the next load', () => {
  const closedAt = '2026-03-15T09:00:00.000Z';
  const arrived = [...thread, staff('2026-03-15T12:00:00.000Z', 'c')];
  assert.equal(unreadStaffCount(arrived, closedAt), 2);
});

test('the server marker wins unless the device has a newer one', () => {
  assert.equal(effectiveSeenAt('2026-03-15T10:00:00.000Z', ''), '2026-03-15T10:00:00.000Z');
  assert.equal(effectiveSeenAt('', '2026-03-15T10:00:00.000Z'), '2026-03-15T10:00:00.000Z');
  assert.equal(effectiveSeenAt('2026-03-15T10:00:00.000Z', '2026-03-15T11:00:00.000Z'), '2026-03-15T11:00:00.000Z');
  assert.equal(effectiveSeenAt('2026-03-15T11:00:00.000Z', '2026-03-15T10:00:00.000Z'), '2026-03-15T11:00:00.000Z');
});

test('reading moves the marker forward and nothing moves it back', () => {
  assert.equal(nextSeenAt(thread, '', true), '2026-03-15T10:00:00.000Z');
  assert.equal(nextSeenAt(thread, '2026-03-15T09:00:00.000Z', true), '2026-03-15T10:00:00.000Z');
  assert.equal(nextSeenAt(thread, '2026-03-15T12:00:00.000Z', true), '2026-03-15T12:00:00.000Z');
  assert.equal(nextSeenAt(thread, '2026-03-15T09:00:00.000Z', false), '2026-03-15T09:00:00.000Z');
});
