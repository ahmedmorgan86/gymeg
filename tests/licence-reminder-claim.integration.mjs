/**
 * The licence reminder cron, run against a real Postgres engine (PGlite) with the
 * real route code. These are the two cases Ahmed raised:
 *
 *  1. Paging across repeated runs. Twenty-one clubs are due the same day and one
 *     run may touch at most twenty, so a second run the same day has to move on to
 *     the club the first run could not reach instead of re-alerting the first
 *     twenty and stopping there.
 *  2. Silent success. A send that returns nothing and throws nothing must not be
 *     recorded as sent, or the club never hears about that step again.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {GET} from '../app/api/cron/licence-reminders/route.ts';

const TODAY = '2026-12-10';
const IN_SEVEN_DAYS = '2026-12-17';
const YESTERDAY = '2020-01-01'; // long past, so the alert pass sees an ended licence on any day the suite runs
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

async function freshDb() {
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA gymos;
    CREATE TABLE gymos.tenants(id text PRIMARY KEY, storage_key text NOT NULL, name text NOT NULL);
    CREATE TABLE gymos.tenant_licenses(tenant_id text NOT NULL, plan_id text, status text NOT NULL, mode text NOT NULL, ends_at date, grace_until timestamptz, cancelled_at timestamptz);
    CREATE TABLE gymos.licence_reminders(
      tenant_id text NOT NULL, days integer NOT NULL, sent_on date NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, days, sent_on));
    CREATE TABLE gymos.subscription_end_alerts(
      tenant_id text NOT NULL, ends_at timestamptz NOT NULL, kind text NOT NULL DEFAULT 'locked',
      alerted_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, ends_at, kind));
    CREATE TABLE gymos.commercial_plans(id text PRIMARY KEY, name text NOT NULL);
    CREATE TABLE gymos.platform_settings(payload jsonb NOT NULL);
    INSERT INTO gymos.platform_settings(payload) VALUES ('{"instapayAddress":"pay@club.test","walletNumber":"01000000000"}'::jsonb);
  `);
  return db;
}

async function addClubs(db, count, endsAt = IN_SEVEN_DAYS) {
  const ids = [];
  for (let n = 1; n <= count; n++) {
    const id = uuid(n);
    ids.push(id);
    await db.query('INSERT INTO gymos.tenants(id,storage_key,name) VALUES($1,$2,$3)', [id, `club-${n}`, `Club ${n}`]);
    await db.query("INSERT INTO gymos.tenant_licenses(tenant_id,status,mode,ends_at) VALUES($1,'active','monthly',$2::date)", [id, endsAt]);
  }
  return ids;
}

function wire(db, {send = () => ({configured: true, sent: 1, failed: 0}), read} = {}) {
  const client = {
    async query(text, params = []) {
      const head = text.trim().split(/\s+/)[0].toUpperCase();
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(head)) { await db.exec(text.trim()); return {rows: [], rowCount: 0}; }
      const result = await db.query(text, params);
      return {rows: result.rows, rowCount: result.affectedRows ?? result.rows.length};
    },
    release() {},
  };
  globalThis.__licPool = {connect: async () => client};
  globalThis.__licToday = TODAY;
  globalThis.__licSends = [];
  globalThis.__licSend = send;
  globalThis.__licRead = read ?? ((owner) => ({state: {branches: [{id: 'main'}], settings: {name: owner}}}));
  globalThis.__licFinish = null;
}

const touched = () => globalThis.__licSends.map((s) => s.owner);
const claims = async (db) => (await db.query('SELECT tenant_id,days,sent_on::text AS sent_on FROM gymos.licence_reminders ORDER BY tenant_id')).rows;

test('twenty-one clubs and two runs the same day: the second run reaches the club the first could not', async () => {
  const db = await freshDb();
  const ids = await addClubs(db, 21);
  wire(db);

  const first = await (await GET(new Request('https://gym.example/api/cron/licence-reminders'))).json();
  assert.equal(first.due, 21, 'all twenty-one clubs are due');
  assert.equal(first.claimed, 20, 'one run claims at most the page of twenty');
  assert.equal(first.skipped, 1, 'the club past the page is reported as skipped, not silently dropped');
  const firstTouched = touched();
  assert.equal(firstTouched.length, 20);
  assert.deepEqual(firstTouched, ids.slice(0, 20).map((id, i) => `club-${i + 1}`), 'the first run touches clubs 1 to 20');

  globalThis.__licSends = [];
  const second = await (await GET(new Request('https://gym.example/api/cron/licence-reminders'))).json();
  assert.equal(second.already, 20, 'the second run sees the first twenty as claimed');
  assert.equal(second.due, 1, 'only the club the first run could not reach is still a candidate');
  assert.deepEqual(touched(), ['club-21'], 'the second run touches club 21, not the first twenty again');
  assert.equal(second.claimed, 1);

  const rows = await claims(db);
  assert.equal(rows.length, 21, 'every club ends the day with exactly one claim');
  assert.deepEqual([...new Set(rows.map((r) => r.tenant_id))].sort(), [...ids].sort());
  assert.equal(rows.every((r) => r.days === 7 && r.sent_on === TODAY), true);

  globalThis.__licSends = [];
  const third = await (await GET(new Request('https://gym.example/api/cron/licence-reminders'))).json();
  assert.equal(third.due, 0, 'a third run has nothing left to do');
  assert.equal(touched().length, 0, 'and sends nothing at all');
});

test('a send that returns nothing and throws nothing is never marked sent', async () => {
  const db = await freshDb();
  await addClubs(db, 1);
  wire(db, {send: () => ({configured: false, sent: 0, failed: 0})});

  const result = await (await GET(new Request('https://gym.example/api/cron/licence-reminders'))).json();
  assert.equal(result.sent, 0);
  assert.equal(result.claimed, 0, 'nothing was delivered, so nothing is claimed');
  assert.equal(result.undelivered, 1, 'the run says out loud that the club reached no device');
  assert.deepEqual(await claims(db), [], 'no claim row is written');

  globalThis.__licSends = [];
  const again = await (await GET(new Request('https://gym.example/api/cron/licence-reminders'))).json();
  assert.equal(again.due, 1, 'the club is still a candidate on the next run');
  assert.equal(touched().length, 1, 'and is tried again rather than lost');
});

test('a send that returns no value at all is not a success either', async () => {
  const db = await freshDb();
  await addClubs(db, 1);
  wire(db, {send: () => undefined});

  const result = await (await GET(new Request('https://gym.example/api/cron/licence-reminders'))).json();
  assert.equal(result.claimed, 0);
  assert.equal(result.undelivered, 1);
  assert.deepEqual(await claims(db), []);
});

test('a club whose read throws stays unclaimed and is retried', async () => {
  const db = await freshDb();
  await addClubs(db, 2);
  let reads = 0;
  wire(db, {read: (owner) => (++reads === 1 ? new Error('workspace read failed') : {state: {branches: [{id: 'main'}], settings: {name: owner}}})});

  const first = await (await GET(new Request('https://gym.example/api/cron/licence-reminders'))).json();
  assert.equal(first.failed, 1);
  assert.equal(first.claimed, 1, 'the readable club is claimed, the failing one is not');
  assert.equal((await claims(db)).length, 1);

  globalThis.__licSends = [];
  const second = await (await GET(new Request('https://gym.example/api/cron/licence-reminders'))).json();
  assert.deepEqual(touched(), ['club-1'], 'the failed club is the only candidate left');
  assert.equal(second.claimed, 1);
  assert.equal((await claims(db)).length, 2);
});

test('a step already claimed today is never sent twice', async () => {
  const db = await freshDb();
  const ids = await addClubs(db, 1);
  await db.query("INSERT INTO gymos.licence_reminders(tenant_id,days,sent_on) VALUES($1,7,$2::date)", [ids[0], TODAY]);
  wire(db);

  const result = await (await GET(new Request('https://gym.example/api/cron/licence-reminders'))).json();
  assert.equal(result.already, 1);
  assert.equal(result.due, 0);
  assert.equal(touched().length, 0);
  assert.equal((await claims(db)).length, 1);
});

// The alert pass compares a club id with a uuid column. A harness that typed the club id as
// uuid hid a missing cast until the route ran for real and answered 500 - so this case runs the
// route against the schema production actually has, with a licence that has already ended.
test('a licence that has ended is read without a type error, and the route answers', async () => {
  const db = await freshDb();
  const [id] = await addClubs(db, 1, YESTERDAY);
  wire(db);
  const response = await GET(new Request('https://gym.example/api/cron/licence-reminders'));
  assert.equal(response.status, 200, 'the route must answer, not 500');
  const result = await response.json();
  assert.ok(result.ended, 'the run reports its end-of-subscription pass');
  assert.equal(result.ended.due, 1, 'the ended licence is a candidate for the alert');
  assert.equal(result.ended.failed + result.ended.sent, 1, 'the alert was either sent or reported as failed, never skipped silently');
  const claims = (await db.query('SELECT tenant_id::text AS tenant_id FROM gymos.subscription_end_alerts')).rows;
  assert.ok(claims.length <= 1, 'a claim exists only when the message was accepted');
  if (claims.length) assert.equal(claims[0].tenant_id, id);
});
