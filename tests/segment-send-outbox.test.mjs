import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {SEGMENT_OUTBOX_INSERT, segmentBatchKey, segmentOutboxId, segmentOutboxParams} from '../app/lib/segment-send.ts';

/** The outbox insert is the one part of a segment send that only a real database can
 *  judge, and it is where a live send failed once. These tests run the actual statement
 *  against a PostgreSQL engine: it must queue one row, and a second identical press must
 *  queue nothing. */

const DDL = `CREATE SCHEMA gymos;
CREATE TABLE gymos.whatsapp_outbox(
 owner_id text NOT NULL, id text NOT NULL, branch text NOT NULL, member_id text NOT NULL,
 rule_id text NOT NULL, occurrence text NOT NULL, status text NOT NULL,
 provider text NOT NULL DEFAULT 'meta', session_id text, message_type text NOT NULL DEFAULT 'rule',
 payload jsonb NOT NULL, PRIMARY KEY(owner_id,id), UNIQUE(owner_id,rule_id,member_id,occurrence));`;

async function seeded() {
  const db = new PGlite();
  await db.exec(DDL);
  return db;
}

function send(day = '2026-12-07') {
  const batch = segmentBatchKey({owner: 'owner1', branch: 'br1', segment: 'unspecified', text: 'مرحبا {name}', day});
  const rows = [{id: segmentOutboxId(batch, 'm1'), memberId: 'm1', phone: '201097905455', text: 'مرحبا Ahmed'}];
  return {batch, rows, params: segmentOutboxParams({owner: 'owner1', branch: 'br1', batch, day, sessionId: 'sess1', rows})};
}

test('the segment outbox insert queues one row for one member', async () => {
  const db = await seeded();
  try {
    const {batch, rows, params} = send();
    const result = await db.query(SEGMENT_OUTBOX_INSERT, params);
    assert.equal(result.affectedRows, 1);
    const stored = await db.query("SELECT owner_id,id,branch,member_id,rule_id,occurrence,status,provider,session_id,message_type,payload->>'to' AS phone,payload->>'batch' AS batch,payload->>'text' AS body FROM gymos.whatsapp_outbox");
    assert.deepEqual(stored.rows, [{
      owner_id: 'owner1', id: rows[0].id, branch: 'br1', member_id: 'm1', rule_id: 'segment:' + batch,
      occurrence: '2026-12-07', status: 'pending', provider: 'wppconnect', session_id: 'sess1',
      message_type: 'segment', phone: '201097905455', batch: 'segment:' + batch, body: 'مرحبا Ahmed',
    }]);
  } finally {
    await db.close();
  }
});

test('a second identical press queues nothing, and a different day queues again', async () => {
  const db = await seeded();
  try {
    const first = send();
    assert.equal((await db.query(SEGMENT_OUTBOX_INSERT, first.params)).affectedRows, 1);
    assert.equal((await db.query(SEGMENT_OUTBOX_INSERT, first.params)).affectedRows, 0);
    const next = send('2026-12-08');
    assert.equal((await db.query(SEGMENT_OUTBOX_INSERT, next.params)).affectedRows, 1);
  } finally {
    await db.close();
  }
});

test('a statement that leaves a parameter untyped is refused by the database', async () => {
  const db = await seeded();
  try {
    const untyped = SEGMENT_OUTBOX_INSERT
      .replace('$3::text,$4::text', '$3,$4')
      .replace("'batch',$3::text", "'batch',$3");
    const {params} = send();
    await assert.rejects(() => db.query(untyped, params), /could not determine data type of parameter/);
  } finally {
    await db.close();
  }
});
