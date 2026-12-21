import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countFor, limitErrorCode, limitVerdict, limitedOperation, overLimit} from '../app/lib/plan-limits.ts';

// Ahmed's rule (18 Dec): a limit printed on the pricing page has to be refused by the server,
// not just described in a form. These tests hold the three cases that matter.
const basic = {branches: 1, members: 150, staff: 5};

test('under the limit is allowed', () => {
  assert.equal(limitVerdict(149, 150), 'allowed');
  assert.equal(limitVerdict(0, 150), 'allowed');
});

test('at the limit is refused', () => {
  assert.equal(limitVerdict(150, 150), 'refused');
  assert.equal(limitVerdict(1, 1), 'refused');
});

test('already past the limit keeps working and is flagged, not frozen', () => {
  assert.equal(limitVerdict(151, 150), 'grandfathered');
});

test('no recorded limit means nothing to enforce', () => {
  assert.equal(limitVerdict(900, 0), 'allowed');
  assert.equal(limitVerdict(900, Number.NaN), 'allowed');
});

test('only the operations that grow a collection are limited', () => {
  assert.equal(limitedOperation('member.save', true), 'members');
  assert.equal(limitedOperation('member.save', false), null);
  assert.equal(limitedOperation('branch.add', false), 'branches');
  assert.equal(limitedOperation('visit.add', true), null);
  assert.equal(limitErrorCode('members'), 'planLimitMembers');
  assert.equal(limitErrorCode('branches'), 'planLimitBranches');
});

test('counts skip archived members and use the club branches', () => {
  const state = {
    members: [{id: 'a', archived: false}, {id: 'b', archived: true}, {id: 'c'}],
    branches: [{id: 'main'}, {id: 'b2'}],
  };
  assert.equal(countFor(state, 'members'), 2);
  assert.equal(countFor(state, 'branches'), 2);
  assert.equal(overLimit(state, {branches: 2, members: 150, staff: 5}), null); // exactly at both limits is not over
  assert.equal(overLimit(state, basic)?.branchCount, 2); // two branches on a one-branch plan is over
  assert.deepEqual(overLimit({members: new Array(160).fill({}), branches: [{id: 'main'}]}, basic)?.memberCount, 160);
});
