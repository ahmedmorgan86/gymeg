import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyOperation} from '../app/lib/domain.ts';
import {permitted} from '../app/lib/access.ts';

// Reception records a check-in at the wrong member, or on the wrong day, and until this existed
// there was no way back. The owner alone may remove one, and the removal is a club event.
const state = () => ({
  members: [
    {id: 'm1', branch: 'main', name: 'أحمد', status: 'active'},
    {id: 'm2', branch: 'main', name: 'سارة', status: 'active'},
  ],
  visits: [
    {id: 'v1', member: 'm1', branch: 'main', day: '2026-12-18', at: '2026-12-18T14:33:00.000Z'},
    {id: 'v2', member: 'm2', branch: 'main', day: '2026-12-17', at: '2026-12-17T10:00:00.000Z'},
  ],
  events: [],
  payments: [],
  classes: [],
  pulse: [],
  receipts: [],
  plans: [],
  invoices: [],
  staff: [],
  cards: [],
  branches: [{id: 'main'}],
  settings: {timezone: 'Africa/Cairo'},
});

test('the owner removes the visit and the club records why', () => {
  const next = applyOperation(state(), {type: 'visit.delete', visit: 'v1', branch: 'main', reason: 'سجلتها بالغلط'}, '2026-12-18T15:00:00.000Z', 'user-owner', (() => { let n = 0; return () => `id-${++n}`; })());
  assert.deepEqual(next.visits.map((v) => v.id), ['v2'], 'only the wrong visit is gone');
  const event = next.events.at(-1);
  assert.equal(event.kind, 'visit.deleted');
  assert.equal(event.subject, 'm1', 'the event names the member whose visit it was');
  assert.equal(event.actor, 'user-owner');
  assert.match(event.detail, /أحمد/);
  assert.match(event.detail, /2026-12-18/);
  assert.match(event.detail, /سجلتها بالغلط/);
});

test('a visit that is not there is refused, not silently ignored', () => {
  assert.throws(() => applyOperation(state(), {type: 'visit.delete', visit: 'nope', branch: 'main'}, '2026-12-18T15:00:00.000Z', 'user-owner', () => 'id'));
});

test('another branch cannot reach the visit', () => {
  assert.throws(() => applyOperation(state(), {type: 'visit.delete', visit: 'v1', branch: 'other'}, '2026-12-18T15:00:00.000Z', 'user-owner', () => 'id'));
});

test('only the owner may delete a visit', () => {
  assert.equal(permitted('owner', 'visit.delete'), true);
  assert.equal(permitted('manager', 'visit.delete'), false);
  assert.equal(permitted('reception', 'visit.delete'), false);
  assert.equal(permitted('coach', 'visit.delete'), false);
});
