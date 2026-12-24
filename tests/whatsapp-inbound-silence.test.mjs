import './acceptance-route-loader.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createHmac } from 'node:crypto';

// The club switch is read from the club state, so the state is the test's only lever: the route
// itself, the router and the reply ledger all run for real.
globalThis.__repliesOn = false;
globalThis.__sql = [];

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

const replyRows = (sql) => {
  if (/FROM gymos\.whatsapp_provider_connections WHERE session_id/.test(sql)) return [{ owner_id: 'club-a', branch: 'main' }];
  if (/SELECT 1 FROM gymos\.whatsapp_messages WHERE owner_id/.test(sql)) return [];
  if (/SELECT id, last_auto_reply_at FROM gymos\.whatsapp_inbox/.test(sql)) return [];
  if (/SELECT gymos\.whatsapp_opted_out/.test(sql)) return [{ out: false }];
  if (/FROM gymos\.whatsapp_auto_replies/.test(sql)) return rules;
  // The route stores the message and trusts the insert's rowCount: zero means a redelivery and the
  // message is dropped. A fake that answers every unlisted statement with [] says "duplicate" to
  // every message, so the store has to answer like a real insert (24 December 2026).
  if (/INSERT INTO gymos\.whatsapp_messages\(/.test(sql)) return [{ stored: 1 }];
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
                globalThis.__sql.push({ sql: String(sql), params: Array.isArray(params) ? params : [] });
                const rows = globalThis.__replyRows(String(sql));
                return { rows, rowCount: rows.length };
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
              settings: { name: 'Morgan Club', timezone: 'Africa/Cairo', whatsappInboundReplies: globalThis.__repliesOn === true },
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

globalThis.__replyRows = replyRows;
globalThis.fetch = async () => Response.json({ ok: true });

const { POST } = await import('../app/api/whatsapp/wpp-webhook/route.ts');
const { ruleAcceptsIntent } = await import('../app/lib/whatsapp-router.ts');

process.env.GYMEG_WPP_WORKER_SECRET = 'test-worker-secret';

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

let counter = 0;
const inbound = (text) => ({
  event: 'onmessage',
  session: 'sess-1',
  from: '201012345678@c.us',
  id: `MSG-${++counter}`,
  body: text,
  sender: { pushname: 'Test' },
});

const run = async (text, repliesOn) => {
  globalThis.__repliesOn = repliesOn;
  globalThis.__sql = [];
  const res = await POST(signed(inbound(text)));
  assert.equal(res.status, 200);
  const calls = globalThis.__sql;
  const hits = (pattern) => calls.filter((c) => pattern.test(c.sql)).length;
  return {
    outbox: hits(/INSERT INTO gymos\.whatsapp_outbox/),
    stored: hits(/INSERT INTO gymos\.whatsapp_messages\(/),
    classified: hits(/UPDATE gymos\.whatsapp_messages SET intent/),
    alerted: hits(/INSERT INTO gymos\.whatsapp_staff_notifications/),
    flagged: hits(/UPDATE gymos\.whatsapp_inbox SET needs_human = true/),
    skipOff: calls.filter((c) => c.params.includes('router.skip') && String(c.params.at(-1)).includes('skip=replies_off')).length,
    calls,
  };
};

const greeting = 'السلام عليكم';
const ruleMatch = 'عايز احجز حصة بكرة';
const unrelated = 'النهاردة الجو حر اوي';

for (const repliesOn of [false, true]) {
  const label = repliesOn ? 'switch on' : 'switch off';

  test(`${label}: a greeting ${repliesOn ? 'gets' : 'gets no'} automatic reply`, async () => {
    const r = await run(greeting, repliesOn);
    assert.equal(r.stored, 1, 'the inbound is stored either way');
    assert.equal(r.classified, 1, 'the inbound is classified either way');
    assert.equal(r.outbox, repliesOn ? 1 : 0);
    if (!repliesOn) {
      assert.equal(r.skipOff, 1, 'the skip is logged with a reason');
      assert.equal(r.alerted, 1, 'a person is still alerted');
    }
  });

  test(`${label}: a rule match ${repliesOn ? 'gets' : 'gets no'} automatic reply`, async () => {
    const r = await run(ruleMatch, repliesOn);
    assert.equal(r.stored, 1);
    assert.equal(r.classified, 1);
    assert.equal(r.outbox, repliesOn ? 1 : 0);
    if (!repliesOn) {
      assert.equal(r.skipOff, 1);
      assert.equal(r.flagged, 1, 'the thread waits for a person instead of looking answered');
      assert.equal(r.alerted, 1, 'a person is still alerted');
    }
  });

  test(`${label}: an unrelated message gets no automatic reply`, async () => {
    const r = await run(unrelated, repliesOn);
    assert.equal(r.stored, 1);
    assert.equal(r.classified, 1);
    assert.equal(r.outbox, 0);
    assert.equal(r.alerted, 1, 'an unrelated message always reaches a person');
  });
}

test('a rule that does not name its classes cannot answer', () => {
  assert.equal(ruleAcceptsIntent(undefined, 'booking'), false);
  assert.equal(ruleAcceptsIntent(null, 'booking'), false);
  assert.equal(ruleAcceptsIntent([], 'booking'), false);
  assert.equal(ruleAcceptsIntent(['support'], 'booking'), false);
  assert.equal(ruleAcceptsIntent(['booking'], 'booking'), true);
});
