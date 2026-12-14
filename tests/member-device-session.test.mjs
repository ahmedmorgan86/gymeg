import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Guards the server half of device-bound fingerprint sign-in (#408, 2026-12-10). The member
// app keeps a device credential and trades it for a session; this module is what turns that
// session cookie into the member RLS answers for. Two things must hold for every request:
// a request with no session cookie must not reach the database at all, and every request that
// does must end its transaction before the connection goes back to the pool, the same rule the
// OTP delivery path broke (#354). A session row that is missing or expired is null, never an
// error and never somebody else's member.
const stubUrl = new URL('./stubs/member-device-deps.mjs', import.meta.url).href;

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith('/app/lib/member-device.ts') && specifier === './database') return next(stubUrl, context);
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
});

const deps = await import('./stubs/member-device-deps.mjs');
const {memberSessionIdentity, memberAttemptOverLimit} = await import('../app/lib/member-device.ts');

const COOKIE = 'a'.repeat(64);

function connection(answer) {
  const statements = [];
  let depth = 0;
  let releases = 0;
  const client = {
    async query(sql, params) {
      const text = String(sql);
      statements.push(text);
      const head = text.trim().split(/\s+/)[0].toUpperCase();
      if (head === 'BEGIN') depth += 1;
      if (head === 'COMMIT' || head === 'ROLLBACK') depth -= 1;
      assert.ok(depth >= 0, `transaction ended without being open: ${text.slice(0, 50)}`);
      return answer(text, params);
    },
    release() {
      releases += 1;
    },
  };
  return {client, statements, get depth() { return depth; }, get releases() { return releases; }};
}

const pool = (conn) => ({
  connect: async () => conn.client,
});

test('a request with no session cookie never reaches the database', async () => {
  let connects = 0;
  deps.__setPool({connect: async () => { connects += 1; throw new Error('the pool must not be used'); }});
  try {
    assert.equal(await memberSessionIdentity(new Request('https://gymeg.com/api/member-portal')), null);
    assert.equal(connects, 0, 'a visitor without a session cookie checked out a connection');
  } finally {
    deps.__setPool(null);
  }
});

test('a live session answers with the member it belongs to and releases clean', async () => {
  const conn = connection((sql) => (sql.includes('member_code_sessions') ? {rows: [{owner_id: 'club-1', member_id: 'member-1', version: 3}]} : {rows: []}));
  deps.__setPool(pool(conn));
  try {
    const request = new Request('https://gymeg.com/api/member-portal', {headers: {cookie: `gymos_member=${COOKIE}`}});
    assert.deepEqual(await memberSessionIdentity(request), {owner_id: 'club-1', member_id: 'member-1', version: 3});
  } finally {
    deps.__setPool(null);
  }
  assert.equal(conn.depth, 0, 'the pool got back a connection still inside a transaction');
  assert.equal(conn.releases, 1);
  // The session digest is what RLS reads, so it has to be the hash of the cookie, not the cookie.
  const setConfig = conn.statements.find((s) => s.includes("set_config('app.member_session'"));
  assert.ok(setConfig, 'the session was never set for RLS');
  assert.ok(!conn.statements.some((s) => s.includes(COOKIE)), 'the raw session token reached the database');
});

test('a revoked or expired session is null, not an error and not a member', async () => {
  const conn = connection(() => ({rows: []}));
  deps.__setPool(pool(conn));
  try {
    const request = new Request('https://gymeg.com/api/member-portal', {headers: {cookie: `gymos_member=${COOKIE}`}});
    assert.equal(await memberSessionIdentity(request), null);
  } finally {
    deps.__setPool(null);
  }
  assert.equal(conn.depth, 0);
  assert.equal(conn.releases, 1);
});

test('a database failure rolls back, throws, and leaves nothing open', async () => {
  const conn = connection((sql) => {
    if (sql.includes('member_code_sessions')) throw new Error('connection reset');
    return {rows: []};
  });
  deps.__setPool(pool(conn));
  try {
    const request = new Request('https://gymeg.com/api/member-portal', {headers: {cookie: `gymos_member=${COOKIE}`}});
    await assert.rejects(memberSessionIdentity(request));
  } finally {
    deps.__setPool(null);
  }
  assert.equal(conn.depth, 0, 'a failure must not hand the pool an open transaction');
  assert.ok(conn.statements.some((s) => s.trim().toUpperCase() === 'ROLLBACK'));
  assert.equal(conn.releases, 1);
});

test('an attempt at the limit is allowed and the one after it is not', async () => {
  const seen = [];
  const client = {
    async query(sql, params) {
      if (String(sql).includes('member_code_attempts')) {
        seen.push(params);
        return {rows: [{attempts: String(params[0] === 'code:3' ? 3 : 4)}]};
      }
      return {rows: []};
    },
  };
  assert.equal(await memberAttemptOverLimit(client, 'code:3', 3), false, 'the third attempt of three was refused');
  assert.equal(await memberAttemptOverLimit(client, 'code:4', 3), true, 'the fourth attempt of three was allowed');
  assert.deepEqual(seen, [['code:3'], ['code:4']], 'the bucket is counted separately per member code');
});
