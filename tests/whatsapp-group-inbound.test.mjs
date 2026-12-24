import './acceptance-route-loader.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createHmac } from 'node:crypto';

// A group message is a thread of its own, and nothing in the club answers it. The route, the
// router and the reply ledger all run for real; only the database and the club state are fakes.

globalThis.__sql = [];
globalThis.__insertRowCount = 1;
globalThis.__throwOn = null;

const rules = [
  {
    id: 'rule-booking',
    enabled: true,
    name: 'Booking',
    keywords: ['احجز'],
    reply_text: 'للحجز كلمنا',
    welcome_text: 'أهلاً بيك في Morgan Club',
    cooldown_minutes: 60,
    intents: ['booking'],
  },
];

const rows = (sql) => {
  if (/FROM gymos\.whatsapp_provider_connections WHERE session_id/.test(sql)) return [{ owner_id: 'club-a', branch: 'main' }];
  if (/SELECT 1 FROM gymos\.whatsapp_messages WHERE owner_id/.test(sql)) return [];
  if (/SELECT id, last_auto_reply_at FROM gymos\.whatsapp_inbox/.test(sql)) return [];
  if (/SELECT gymos\.whatsapp_opted_out/.test(sql)) return [{ out: false }];
  if (/FROM gymos\.whatsapp_auto_replies/.test(sql)) return rules;
  if (/FROM gymos\.whatsapp_auto_reply_sends/.test(sql)) return [];
  if (/FROM gymos\.whatsapp_staff_notifications/.test(sql)) return [];
  return [];
};

registerHooks({
  load(url, context, next) {
    if (url.endsWith('/app/lib/database.ts')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export const getPool = () => ({
            connect: async () => ({
              query: async (sql, params) => {
                const s = String(sql);
                if (globalThis.__throwOn && globalThis.__throwOn.test(s)) {
                  globalThis.__sql.push({ sql: 'THROW', params: [] });
                  throw new Error('router exploded');
                }
                globalThis.__sql.push({ sql: s, params: Array.isArray(params) ? params : [] });
                const r = globalThis.__rows(s);
                const rowCount = /INSERT INTO gymos\\.whatsapp_messages\\(/.test(s) ? globalThis.__insertRowCount : r.length;
                return { rows: r, rowCount };
              },
              release: () => {},
            }),
            query: async () => ({ rows: [], rowCount: 0 }),
            on: () => {},
          });
        `,
      };
    }
    if (url.endsWith('/app/lib/server-workspace.ts')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export const reply = (data, status = 200) => Response.json(data, { status });
          export const readSpaceCore = async () => ({
            state: {
              settings: { name: 'Morgan Club', timezone: 'Africa/Cairo', whatsappInboundReplies: true },
              branches: [{ id: 'main', name: 'Main' }],
              members: [],
            },
          });
        `,
      };
    }
    return next(url, context);
  },
});

globalThis.__rows = rows;
globalThis.fetch = async () => Response.json({ ok: true });

const { POST } = await import('../app/api/whatsapp/wpp-webhook/route.ts');

process.env.GYMEG_WPP_WORKER_SECRET = 'test-worker-secret';

const GROUP = '120363422331798630';
const AUTHOR = '1234567890123456@lid';

// The shape the bridge actually sent on 24 Dec: the group in `from`, the person in `author`, and
// the author a linked id rather than a phone number.
const groupMessage = (over = {}) => ({
  event: 'onmessage',
  session: 'sess-1',
  from: `${GROUP}@g.us`,
  chatId: `${GROUP}@g.us`,
  author: AUTHOR,
  id: `false_${GROUP}@g.us_9f2c1a6b_${AUTHOR}`,
  body: 'السلام عليكم',
  timestamp: 1798145172,
  sender: { pushname: 'أحمد' },
  ...over,
});

const signed = (body) => {
  const raw = JSON.stringify(body);
  const ts = String(Date.now());
  const sig = createHmac('sha256', process.env.GYMEG_WPP_WORKER_SECRET).update(`${ts}.${raw}`).digest('hex');
  return new Request('https://gymeg.example.test/api/whatsapp/wpp-webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-gymeg-worker-timestamp': ts, 'x-gymeg-worker-signature': sig },
    body: raw,
  });
};

const run = async (payload) => {
  globalThis.__sql = [];
  const res = await POST(signed(payload));
  return { res, calls: globalThis.__sql };
};

const indexOf = (calls, pattern) => calls.findIndex((c) => pattern.test(c.sql));

test('a group message is stored on the group thread, with the sender WhatsApp sent', async () => {
  const { res, calls } = await run(groupMessage());
  assert.equal(res.status, 200);

  const insert = calls.find((c) => /INSERT INTO gymos\.whatsapp_messages\(/.test(c.sql));
  assert.ok(insert, 'the message is stored');
  assert.match(insert.sql, /sender_ref, sender_name/);
  assert.equal(insert.params[7], AUTHOR, 'the author is kept exactly as it arrived');
  assert.equal(insert.params[8], 'أحمد', 'the name WhatsApp sent is kept next to it');

  const inbox = calls.find((c) => /INSERT INTO gymos\.whatsapp_inbox/.test(c.sql));
  assert.ok(inbox, 'the thread is created');
  assert.equal(inbox.params[5], `group:${GROUP}`, 'the thread shows the group, not a phone');
  assert.equal(inbox.params[7], 'group', 'the thread is marked as a group');
});

test('nothing answers a group, even when the words match a rule', async () => {
  const { calls } = await run(groupMessage({ body: 'عايز احجز حصة بكرة' }));
  assert.equal(calls.filter((c) => /INSERT INTO gymos\.whatsapp_outbox/.test(c.sql)).length, 0, 'no reply is queued');
  const skip = calls.find((c) => c.params.includes('router.skip') && String(c.params.at(-1)).includes('skip=group'));
  assert.ok(skip, 'the decision not to answer is written down');
  assert.equal(
    calls.filter((c) => /UPDATE gymos\.whatsapp_inbox SET needs_human = true/.test(c.sql)).length,
    1,
    'the group waits for a person'
  );
});

test('a redelivered group message is stored once', async () => {
  globalThis.__insertRowCount = 0;
  const { res, calls } = await run(groupMessage());
  globalThis.__insertRowCount = 1;
  assert.equal(res.status, 200);
  assert.equal(calls.filter((c) => /INSERT INTO gymos\.whatsapp_messages\(/.test(c.sql)).length, 1);
  assert.ok(calls.some((c) => String(c.params.at(-1)).includes('reason=dup')), 'the redelivery is counted');
  assert.equal(calls.filter((c) => /INSERT INTO gymos\.whatsapp_inbox/.test(c.sql)).length, 0, 'the thread is not touched again');
});

test('a router that throws cannot undo the stored message', async () => {
  // The failure lands where a rule would queue its reply: inside the second transaction, after the
  // message and its thread are already committed.
  globalThis.__throwOn = /INSERT INTO gymos\.whatsapp_outbox/;
  const { calls } = await run({
    event: 'onmessage',
    session: 'sess-1',
    from: '201012345678@c.us',
    id: 'msg-1',
    body: 'عايز احجز حصة بكرة',
    timestamp: 1798145172,
    sender: { pushname: 'Test' },
  });
  globalThis.__throwOn = null;

  const stored = indexOf(calls, /INSERT INTO gymos\.whatsapp_messages\(/);
  const thrown = indexOf(calls, /^THROW$/);
  assert.ok(stored >= 0, 'the message was written');
  assert.ok(thrown > stored, 'the router ran after the message was written');

  const commit = calls.findIndex((c, i) => i > stored && i < thrown && c.sql === 'COMMIT');
  assert.ok(commit > stored, 'the message was committed before the router ran');
  assert.ok(commit < thrown, 'the commit came before the failure');
  const thread = indexOf(calls, /INSERT INTO gymos\.whatsapp_inbox/);
  assert.ok(thread > 0 && thread < commit, 'the thread was committed with the message');
  const begins = calls.filter((c) => c.sql === 'BEGIN').length;
  assert.equal(begins, 2, 'two transactions: the message first, the answer second');
});
