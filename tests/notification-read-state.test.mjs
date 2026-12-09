import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mergeRead,parseRead,seenIds,unreadCount} from '../app/lib/notification-read-state.ts';

const notices = [
  {id: 'pulse:pulse-v1|gap|m1|2026-12-09|2026-11-01|2027-01-01:2026-12-09:2026-11-01', pulse: true, isMessage: false},
  {id: 'msg:abc', pulse: false, isMessage: true, memberId: 'm2'},
  {id: 'err-1', pulse: false, isMessage: false},
];

test('unread counts only ids that were never marked', () => {
  assert.equal(unreadCount(notices, []), 3);
  assert.equal(unreadCount(notices, [notices[0].id]), 2);
  assert.equal(unreadCount(notices, seenIds(notices)), 0);
});

// The badge stayed at the same number because opening and reading wrote nothing. Closing the
// panel now marks what was on screen, which is exactly this call.
test('closing after reading clears the badge', () => {
  const read = mergeRead(parseRead('[]'), seenIds(notices));
  assert.equal(unreadCount(notices, read), 0);
});

test('a notice that arrives after the read pass still counts', () => {
  const read = mergeRead([], seenIds(notices));
  const later = [...notices, {id: 'pulse:new', pulse: true, isMessage: false}];
  assert.equal(unreadCount(later, read), 1);
});

test('read ids dedupe and keep the newest 500', () => {
  assert.deepEqual(mergeRead(['a'], ['a', 'b']), ['a', 'b']);
  const many = Array.from({length: 620}, (_, i) => 'id' + i);
  const capped = mergeRead([], many);
  assert.equal(capped.length, 500);
  assert.equal(capped[0], 'id120');
  assert.equal(capped.at(-1), 'id619');
});

test('a corrupt or non-array stored value reads as nothing', () => {
  assert.deepEqual(parseRead('not json'), []);
  assert.deepEqual(parseRead('{"a":1}'), []);
  assert.deepEqual(parseRead('[1,"x",null]'), ['x']);
});
