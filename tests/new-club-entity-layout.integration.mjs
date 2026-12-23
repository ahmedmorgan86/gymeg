import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';

// 23 December 2026: a brand-new club answered 501 on every bounded read - today-visits, last-visits,
// open-visits, member-candidates, visit-trend, quota-issues - because the seed wrote one legacy
// payload and `_entityStorage` is only set by the first write. That is the first screen a paying
// customer sees, so this test does what the customer does: create a club that has never been
// written, then read all six bounded endpoints against it.
const db = globalThis.__entityDb = await bootstrapDb();
after(() => db.close());

const owner = 'new-club-owner';

test('a club that has never been written is stored in the entity layout, so all six bounded reads answer', async () => {
  await db.query('DELETE FROM gymos.gym_entities WHERE owner_id=$1', [owner]);
  await db.query('DELETE FROM gymos.gym_states WHERE user_id=$1', [owner]);
  await db.query('DELETE FROM gymos.gym_photos WHERE owner_id=$1', [owner]);

  globalThis.__qaOwner = owner;
  globalThis.__qaUser = {userId: owner};
  globalThis.__pgPool = {
    query: (sql, values) => db.query(sql, values),
    connect: async () => ({query: (sql, values) => db.query(sql, values), release() {}}),
  };

  const {readSpace} = await import('../app/lib/server-workspace.ts');
  const {state} = await readSpace(owner);
  assert.ok(state.branches.length > 0, 'the seeded club has its default branch');

  const row = (await db.query('SELECT payload FROM gymos.gym_states WHERE user_id=$1', [owner])).rows[0];
  assert.equal(JSON.parse(row.payload)._entityStorage, 1, 'the seeded club is stored in the entity layout, not as one legacy payload');

  const {isEntityLayout} = await import('../app/lib/member-history.ts');
  const {sliceBackend} = await import('../app/lib/workspace-reads.ts');
  assert.equal(await isEntityLayout(sliceBackend(), owner), true, 'the bounded-read guard accepts a freshly seeded club');

  const branch = state.branches[0].id;
  const today = new Date().toISOString().slice(0, 10);
  const q = (path, params) => new Request(`https://example.test/api/workspace/${path}?${new URLSearchParams(params)}`, {headers: {origin: 'https://example.test', 'X-GymOS-Tenant': owner}});
  const reads = [
    ['today-visits', {branch, day: today}],
    ['last-visits', {branch, today}],
    ['open-visits', {branch}],
    ['member-candidates', {branch}],
    ['visit-trend', {branch, today, period: '7'}],
    ['quota-issues', {branch}],
  ];
  const results = [];
  for (const [path, params] of reads) {
    const {GET} = await import(`../app/api/workspace/${path}/route.ts`);
    const response = await GET(q(path, params));
    const body = await response.text();
    results.push(`${path}: ${response.status}`);
    assert.notEqual(response.status, 501, `${path} must not fail closed on a brand-new club (got ${response.status} ${body.slice(0, 200)})`);
    assert.equal(response.status, 200, `${path} must answer 200 on a brand-new club (got ${response.status} ${body.slice(0, 200)})`);
  }
  console.log('bounded reads:', results.join(', '));
});
