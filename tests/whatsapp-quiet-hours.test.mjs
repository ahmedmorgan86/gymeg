import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {automatedWhatsAppAllowed, AUTOMATED_WPP_ROW} from '../app/lib/whatsapp-quiet-hours.ts';

test('Cairo quiet hours include summer DST and resume exactly at 09:00', () => {
  assert.equal(automatedWhatsAppAllowed('2026-12-10T21:00:00Z'), false); // 23:00 Cairo
  assert.equal(automatedWhatsAppAllowed('2026-12-11T07:30:00Z'), true);  // 09:30 Cairo
  assert.equal(automatedWhatsAppAllowed('2026-12-11T06:59:59Z'), false);
  assert.equal(automatedWhatsAppAllowed('2026-12-11T07:00:00Z'), true);
  assert.equal(automatedWhatsAppAllowed('2026-12-11T19:00:00Z'), false);
  assert.equal(automatedWhatsAppAllowed('2026-07-11T06:30:00Z'), true);
});

test('23:00 Cairo leaves automation pending; 09:30 admits it; direct sends and OTP bypass', async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`CREATE TABLE outbox(id text,message_type text,payload jsonb,status text DEFAULT 'pending');
      INSERT INTO outbox(id,message_type,payload) VALUES
      ('manual','rule','{}'),('otp','auth_otp','{}'),('reply','manual_reply','{}'),
      ('invoice','rule','{"kind":"invoice"}'),('rule','rule','{"rule":{}}'),
      ('pulse','rule','{"pulse":"p1"}'),('reminder','rule','{"kind":"renewal"}'),
      ('marked','rule','{"source":"automation"}');`);
    const claimAt = async (time) => (await pg.query(`UPDATE outbox o SET status='sending'
      WHERE status='pending' AND ($1::boolean OR NOT (${AUTOMATED_WPP_ROW})) RETURNING id`,
      [automatedWhatsAppAllowed(time)])).rows.map(r=>r.id).sort();
    assert.deepEqual(await claimAt('2026-12-10T21:00:00Z'), ['invoice','manual','otp','reply']);
    assert.deepEqual(await claimAt('2026-12-11T07:30:00Z'), ['marked','pulse','reminder','rule']);
  } finally { await pg.close(); }
});
