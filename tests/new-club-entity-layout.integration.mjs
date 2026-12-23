import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';

// 23 December 2026: a brand-new club answered 501 on every bounded read - today-visits, last-visits,
// open-visits, member-candidates, visit-trend, quota-issues - because the seed wrote one legacy
// payload and `_entityStorage` is only set by the first write. That is the first screen a paying
// customer sees, so this test does what the customer does: read a club that has never been written.
const db = globalThis.__entityDb = await bootstrapDb();
after(() => db.close());

const owner = 'new-club-owner';

test('a club that has never been written is stored in the entity layout, so bounded reads answer', async () => {
  await db.query('DELETE FROM gymos.gym_entities WHERE owner_id=$1', [owner]);
  await db.query('DELETE FROM gymos.gym_states WHERE user_id=$1', [owner]);

  globalThis.__qaContext = {
    owner, tenantId: 'tenant-new', role: 'owner', branches: null,
    license: {mode: 'perpetual', status: 'active', starts_at: '2026-01-01T00:00:00Z', ends_at: null, maintenance_until: null},
    user: {userId: 'owner-user'},
  };
  const {readSpace} = await import('../app/lib/server-workspace.ts');
  const {state} = await readSpace(owner);
  assert.ok(state.branches.length > 0, 'the seeded club has its default branch');

  const row = (await db.query('SELECT payload FROM gymos.gym_states WHERE user_id=$1', [owner])).rows[0];
  assert.equal(JSON.parse(row.payload)._entityStorage, 1, 'the seeded club is stored in the entity layout, not as one legacy payload');

  const entities = (await db.query('SELECT collection FROM gymos.gym_entities WHERE owner_id=$1', [owner])).rows;
  assert.ok(entities.length > 0, 'the seeded club has entity rows to read');

  const {isEntityLayout} = await import('../app/lib/member-history.ts');
  const {sliceBackend} = await import('../app/lib/workspace-reads.ts');
  assert.equal(await isEntityLayout(sliceBackend(), owner), true, 'the bounded-read guard accepts a freshly seeded club');

  const {GET} = await import('../app/api/workspace/today-visits/route.ts');
  const request = new Request(`https://example.test/api/workspace/today-visits?branch=${encodeURIComponent(state.branches[0].id)}&day=2026-12-23`, {headers: {origin: 'https://example.test', 'X-GymOS-Tenant': 'tenant-new'}});
  const response = await GET(request);
  assert.notEqual(response.status, 501, 'today-visits must not fail closed on a brand-new club');
});
