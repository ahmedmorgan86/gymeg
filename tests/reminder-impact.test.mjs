import test from 'node:test';
import assert from 'node:assert/strict';
import {reminderImpact} from '../app/lib/reminder-impact.ts';

const member = (id, extra = {}) => ({id, name: id, phone: '0100000000' + id.slice(-1), branch: 'b1', expires: '2027-01-01', ...extra});
const visit = (member, day) => ({id: 'v' + member + day, member, day, branch: 'b1'});

const state = {
  branches: [{id: 'b1'}],
  members: [
    member('m1'),                                     // never visited -> absent now
    member('m2'),                                     // visited today -> present
    member('m3', {expires: '2026-01-01'}),            // expired -> not active, not counted
    member('m4', {archived: true}),                   // archived -> not counted
    member('m5'),                                     // last visited 40 days ago -> absent now, absent before
    member('m6'),                                     // visited 40 days ago -> absent now, present before
  ],
  visits: [visit('m2', '2026-12-25'), visit('m5', '2026-11-15'), visit('m6', '2026-11-20')],
};

test('counts active members with zero visits in the last 30 days', () => {
  const r = reminderImpact(state, '2026-12-25', 'b1');
  assert.deepEqual(r.members.map(m => m.id).sort(), ['m1', 'm5', 'm6']);
  assert.equal(r.current, 3);
});

test('the window before is the 30 days prior, over the same active test', () => {
  const r = reminderImpact(state, '2026-12-25', 'b1');
  // Only m1: m5 (15 Nov) and m6 (20 Nov) both visited inside 27 Oct-25 Nov.
  assert.equal(r.previous, 1);
  assert.equal(r.delta, 2);
});

test('windows are the 30 days ending today, and the 30 before them', () => {
  const r = reminderImpact(state, '2026-12-25', 'b1');
  assert.equal(r.to, '2026-12-25');
  assert.equal(r.from, '2026-11-26');
  assert.equal(r.previousTo, '2026-11-25');
  assert.equal(r.previousFrom, '2026-10-27');
});

test('a member never seen has no last visit, and the list puts the longest absent first', () => {
  const r = reminderImpact(state, '2026-12-25', 'b1');
  assert.equal(r.members[0].id, 'm1');
  assert.equal(r.members[0].lastVisit, null);
  assert.equal(r.members.find(m => m.id === 'm5').daysSince, 40);
});
