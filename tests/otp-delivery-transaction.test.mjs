import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// The defect this guards (PR #354, 2026-12-10): deliverOtp opens a transaction and sets
// app.actor, then returned early when the account had no club membership. `finally` only
// released the client, so the pool got back a connection still inside BEGIN with the actor
// config applied, and the next caller inherited it. The review the owner forwarded found it;
// the fix rolls back before that early return. Every branch below therefore has to hand the
// pool a connection with no transaction open, and the last test borrows the same connection
// twice to show the next caller would inherit it.
const stubUrl = new URL('./stubs/otp-delivery-deps.mjs', import.meta.url).href;
const doubled = new Set(['./database.ts', './wppconnect.ts', './sms-settings-store.ts', './sms-provider.ts']);

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith('/app/lib/otp-delivery.ts') && doubled.has(specifier)) return next(stubUrl, context);
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
});

// One connection, driven by a script of [substring, answer] pairs, that keeps its own
// transaction depth so a caller that forgets to end its transaction is visible.
function connection(script) {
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
      assert.ok(depth >= 0, `transaction ended without being open: ${text.slice(0, 60)}`);
      const found = script.find(([match]) => text.includes(match));
      if (!found) return {rows: [], rowCount: 0};
      const answer = found[1];
      if (typeof answer === 'function') return answer(text, params);
      return answer;
    },
    release() {
      releases += 1;
    },
  };
  return {
    client,
    statements,
    get depth() {
      return depth;
    },
    get releases() {
      return releases;
    },
    head() {
      return statements.map((s) => s.trim().split(/\s+/)[0].toUpperCase());
    },
  };
}

const poolOf = (conn) => ({connect: async () => conn.client});

async function withPool(conn, run) {
  const deps = await import('./stubs/otp-delivery-deps.mjs');
  deps.__setPool(poolOf(conn));
  deps.__reset();
  try {
    return await run(deps);
  } finally {
    deps.__setPool(null);
  }
}

const membership = ['tenant_memberships', {rows: [{tenant_id: 'tenant-1', role: 'owner'}]}];
const tenant = ['FROM gymos.tenants', {rows: [{storage_key: 'club-1'}]}];
const open = ['BEGIN', {rows: []}];

test('an account with no club membership ends its transaction before the connection goes back', async () => {
  const conn = connection([open, ['tenant_memberships', {rows: []}]]);
  const result = await withPool(conn, async () => {
    const {deliverOtp} = await import('../app/lib/otp-delivery.ts');
    return deliverOtp({userId: 'user-1', phone: '+201000000001', code: '123456'});
  });
  assert.deepEqual(result, {ok: false, reason: 'unknownAccount'});
  assert.ok(conn.head().includes('ROLLBACK'), 'the early return never rolled back');
  assert.equal(conn.depth, 0, 'the pool got back a connection still inside BEGIN');
  assert.equal(conn.releases, 1, 'released exactly once');
});

test('a code delivered over the club WhatsApp session commits and releases clean', async () => {
  const conn = connection([
    open,
    membership,
    tenant,
    ['whatsapp_provider_connections', {rows: [{branch: 'main', session_id: 'session-1'}]}],
    ['INSERT INTO gymos.whatsapp_outbox', {rows: [{id: 'outbox-1'}], rowCount: 1}],
  ]);
  const result = await withPool(conn, async (deps) => {
    const {deliverOtp} = await import('../app/lib/otp-delivery.ts');
    const out = await deliverOtp({userId: 'user-1', phone: '+201000000001', code: '123456'});
    assert.equal(deps.sent.worker, 1, 'the worker is woken for a queued WhatsApp code');
    return out;
  });
  assert.deepEqual(result, {ok: true, channel: 'whatsapp', club: 'club-1'});
  assert.equal(conn.depth, 0);
  assert.equal(conn.head().at(-1), 'COMMIT', 'a successful send commits last');
  assert.equal(conn.releases, 1);
});

test('a code delivered over the club SMS gateway commits and releases clean', async () => {
  const conn = connection([
    open,
    membership,
    tenant,
    ['whatsapp_provider_connections', {rows: []}],
    ['FROM gymos.gym_states', {rows: [{payload: JSON.stringify({branches: [{id: 'branch-1'}]})}]}],
  ]);
  const result = await withPool(conn, async (deps) => {
    const {deliverOtp} = await import('../app/lib/otp-delivery.ts');
    const out = await deliverOtp({userId: 'user-1', phone: '+201000000001', code: '123456'});
    assert.equal(deps.sent.sms.length, 1, 'the SMS gateway was asked once');
    assert.equal(deps.sent.sms[0].to, '+201000000001');
    return out;
  });
  assert.deepEqual(result, {ok: true, channel: 'sms', club: 'club-1'});
  assert.equal(conn.depth, 0);
  assert.equal(conn.releases, 1);
});

test('a club with no channel commits its transaction and reports noChannel', async () => {
  const conn = connection([
    open,
    membership,
    tenant,
    ['whatsapp_provider_connections', {rows: []}],
    ['FROM gymos.gym_states', {rows: [{payload: JSON.stringify({branches: []})}]}],
  ]);
  const result = await withPool(conn, async () => {
    const {deliverOtp} = await import('../app/lib/otp-delivery.ts');
    return deliverOtp({userId: 'user-1', phone: '+201000000001', code: '123456'});
  });
  assert.deepEqual(result, {ok: false, reason: 'noChannel'});
  assert.equal(conn.depth, 0);
  assert.equal(conn.releases, 1);
});

test('a database error rolls back, reports failed, and leaves nothing open', async () => {
  const conn = connection([
    open,
    [
      'tenant_memberships',
      () => {
        throw new Error('connection reset');
      },
    ],
  ]);
  const result = await withPool(conn, async () => {
    const {deliverOtp} = await import('../app/lib/otp-delivery.ts');
    return deliverOtp({userId: 'user-1', phone: '+201000000001', code: '123456'});
  });
  assert.deepEqual(result, {ok: false, reason: 'failed'});
  assert.equal(conn.depth, 0, 'a failure must not hand the pool an open transaction');
  assert.ok(conn.head().includes('ROLLBACK'));
  assert.equal(conn.releases, 1);
});

test('the next caller on the same pooled connection starts outside a transaction', async () => {
  // The leak was invisible to the caller that caused it: the next one got a connection
  // already inside BEGIN, with app.actor set for the previous account.
  const conn = connection([
    open,
    [
      'tenant_memberships',
      () => {
        asked += 1;
        return {rows: asked === 1 ? [] : [{tenant_id: 'tenant-1', role: 'owner'}]};
      },
    ],
    ['FROM gymos.tenants', {rows: [{storage_key: 'club-1'}]}],
    ['whatsapp_provider_connections', {rows: [{branch: 'main', session_id: 'session-1'}]}],
    ['INSERT INTO gymos.whatsapp_outbox', {rows: [{id: 'outbox-1'}], rowCount: 1}],
  ]);
  let asked = 0;
  const seen = [];
  const deps = await import('./stubs/otp-delivery-deps.mjs');
  deps.__setPool({
    connect: async () => {
      seen.push(conn.depth);
      return conn.client;
    },
  });
  try {
    const {deliverOtp} = await import('../app/lib/otp-delivery.ts');
    assert.deepEqual(await deliverOtp({userId: 'user-1', phone: '+201000000001', code: '111111'}), {ok: false, reason: 'unknownAccount'});
    const second = await deliverOtp({userId: 'user-2', phone: '+201000000002', code: '222222'});
    assert.deepEqual(second, {ok: true, channel: 'whatsapp', club: 'club-1'});
  } finally {
    deps.__setPool(null);
  }
  assert.deepEqual(seen, [0, 0], 'the second caller borrowed a connection that was still inside a transaction');
});
