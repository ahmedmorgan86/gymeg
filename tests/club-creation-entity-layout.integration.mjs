import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';

// 23 December 2026, measured on the live build 6925a72f: a club created through the real creation
// path ("Audit Club 2 post-fix", 15:58 EET) answered 501 on nine bounded endpoints - today-visits,
// quota-issues, member-candidates, last-visits, open-visits, visit-trend, attendance,
// report-payments, dues - while /api/presence answered 200. The read-path seed never runs for that
// club because the creation path inserts the row itself, as one legacy payload. This test creates a
// club the way the product creates one and then reads the nine endpoints the console reads.
const db = globalThis.__entityDb = await bootstrapDb();
after(() => db.close());

process.env.GYMOS_COMMERCIAL = '1';
process.env.GYMOS_DATA_BACKEND = 'postgres';
for (const flag of ['GYMOS_TODAY_VISITS', 'GYMOS_LAST_VISITS', 'GYMOS_OPEN_VISITS', 'GYMOS_MEMBER_SUMMARIES', 'GYMOS_VISIT_TREND', 'GYMOS_QUOTA_ISSUES', 'GYMOS_ATTENDANCE', 'GYMOS_REPORT_PAYMENTS', 'GYMOS_DUES']) process.env[flag] = '1';

const user = {userId: 'owner-creation', email: 'owner@example.test', displayName: 'Owner', avatarUrl: null, uploadedAvatar: null};

test('a club created through the commercial creation path is stored in the entity layout, and the nine console reads answer 200', async () => {
  globalThis.__qaUser = user;
  globalThis.__pgPool = {
    query: (sql, values) => db.query(sql, values),
    connect: async () => ({query: (sql, values) => db.query(sql, values), release() {}}),
  };
  // The catalogue row the creation flow copies the licence limits from.
  await db.query("INSERT INTO gymos.commercial_plans(id,name,currency,monthly_minor,annual_minor,perpetual_minor,maintenance_minor,limits,published) VALUES('custom','Custom','EGP',0,0,0,0,'{}'::jsonb,true) ON CONFLICT(id) DO UPDATE SET published=true");

  const {commercialAction} = await import('../app/lib/commercial.ts');
  const created = await commercialAction(user, {action: 'create', name: 'Audit Club creation', startTrial: true});
  assert.equal(created.created, true, 'the creation flow reports a created club');
  const clubId = created.id;

  const tenant = (await db.query('SELECT storage_key FROM gymos.tenants WHERE id=$1', [clubId])).rows[0];
  assert.ok(tenant, 'the tenant row exists');
  const owner = tenant.storage_key;

  const payload = (await db.query('SELECT payload FROM gymos.gym_states WHERE user_id=$1', [owner])).rows[0];
  assert.ok(payload, 'the club has a state row');
  assert.equal(JSON.parse(payload.payload)._entityStorage, 1, 'the club created by the product is stored in the entity layout');

  // The console reads with the club selected, exactly as the browser does.
  globalThis.__qaOwner = clubId;
  const branch = 'main';
  const today = new Date().toISOString().slice(0, 10);
  const from = today, to = today;
  const reads = [
    ['today-visits', {branch, day: today}],
    ['quota-issues', {branch}],
    ['member-candidates', {branch}],
    ['last-visits', {branch, today}],
    ['open-visits', {branch}],
    ['visit-trend', {branch, today, period: '7'}],
    ['attendance', {branch, day: today}],
    ['report-payments', {branch, from, to}],
    ['dues', {branch}],
  ];
  const results = [];
  for (const [path, params] of reads) {
    const {GET} = await import(`../app/api/workspace/${path}/route.ts`);
    const request = new Request(`https://example.test/api/workspace/${path}?${new URLSearchParams(params)}`, {headers: {origin: 'https://example.test', 'X-GymOS-Tenant': clubId}});
    const response = await GET(request);
    const body = await response.text();
    results.push(`${path}: ${response.status}`);
    assert.equal(response.status, 200, `${path} must answer 200 on a club created by the product (got ${response.status} ${body.slice(0, 160)})`);
  }
  console.log('nine console reads:', results.join(', '));
});
