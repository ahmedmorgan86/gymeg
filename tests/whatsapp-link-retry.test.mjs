import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const route = readFileSync(new URL('../app/api/whatsapp/route.ts', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../app/whatsapp-panel.tsx', import.meta.url), 'utf8');

test('retries request linking without disconnecting, cancelling messages, or claiming a new QR', async () => {
  const connect = route.slice(route.indexOf("if (body.action === 'wpp.connect')"), route.indexOf("if (body.action === 'wpp.refresh')"));
  assert.doesNotMatch(connect, /whatsapp_outbox/);
  const sql = connect.match(/`(INSERT INTO gymos\.whatsapp_provider_connections[\s\S]+?)`/)?.[1];
  assert.ok(sql);
  const retry = panel.slice(panel.indexOf('{handshakeStuck &&'), panel.indexOf('{wpp?.status !== \'CONNECTED\' && wpp?.pairing_code'));
  assert.match(retry, /wpp\.connect/);
  assert.doesNotMatch(retry, /wpp\.disconnect|Generate a new code/);
  assert.match(retry, /!qrExpired && <img/);
  assert.match(retry, /Request a new code/);
  const db = new PGlite();
  try {
    await db.exec(`CREATE SCHEMA gymos;
      CREATE TABLE gymos.whatsapp_provider_connections (owner_id text, branch text, provider text,
        session_id text, status text, desired_action text, last_error text, qr_data_url text,
        qr_expires_at timestamptz, pairing_phone text, pairing_code text, pairing_code_expires_at timestamptz,
        updated_at timestamptz, PRIMARY KEY(owner_id, branch));
      CREATE TABLE gymos.whatsapp_outbox (owner_id text, branch text, status text);
      INSERT INTO gymos.whatsapp_outbox VALUES ('rehearsal','main','pending'),('rehearsal','main','pending');`);
    await db.query(sql, ['rehearsal', 'main', 'demo-session', '201000000000']);
    await db.exec(`UPDATE gymos.whatsapp_provider_connections SET status='WAITING_FOR_QR',qr_data_url='old',qr_expires_at=now();`);
    await db.query(sql, ['rehearsal', 'main', 'demo-session', null]);
    assert.deepEqual((await db.query('SELECT status FROM gymos.whatsapp_outbox')).rows, [{status:'pending'},{status:'pending'}]);
    const {rows} = await db.query('SELECT status,desired_action,qr_data_url,qr_expires_at,pairing_phone FROM gymos.whatsapp_provider_connections');
    assert.deepEqual(rows, [{status:'STARTING',desired_action:'connect',qr_data_url:null,qr_expires_at:null,pairing_phone:null}]);
  } finally { await db.close(); }
});
