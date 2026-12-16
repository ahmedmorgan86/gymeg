import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {registerHooks} from 'node:module';
registerHooks({
 resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}},
 load(url,c,n){return n(url,c);}
});
const {ackMessageId, receiptFromAck, outboxReceiptSql} = await import('../app/lib/whatsapp-receipts.ts');

// A delivery receipt is what the phone did, and WPP sends the same one more than once and
// out of order. These cases pin the ordering: a late 'sent' ack must never take a row back
// from 'delivered' or 'read', because that would tell a club its message was not delivered
// when it was.
async function fresh() {
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA gymos;
    CREATE TABLE gymos.whatsapp_outbox (
      owner_id text NOT NULL, id text NOT NULL, provider_id text,
      delivery_status text, delivery_updated_at timestamptz,
      PRIMARY KEY (owner_id, id)
    );
    INSERT INTO gymos.whatsapp_outbox(owner_id, id, provider_id) VALUES ('owner-a', 'row-1', 'wamid-1');
  `);
  return db;
}

const status = async (db) => (await db.query("SELECT delivery_status FROM gymos.whatsapp_outbox WHERE id = 'row-1'")).rows[0].delivery_status;
const ack = async (db, n) => db.query(outboxReceiptSql(), ['owner-a', 'wamid-1', receiptFromAck(n)]);

test('an ack maps to the receipt it means, and anything else maps to nothing', () => {
  assert.equal(receiptFromAck(1), 'sent');
  assert.equal(receiptFromAck(2), 'delivered');
  assert.equal(receiptFromAck(3), 'read');
  assert.equal(receiptFromAck(0), null);
  assert.equal(receiptFromAck(9), null);
  assert.equal(receiptFromAck('2'), 'delivered');
  assert.equal(receiptFromAck(undefined), null);
});

test('receipts only move forward, whatever order they arrive in', async () => {
  const db = await fresh();
  try {
    await ack(db, 2);
    assert.equal(await status(db), 'delivered');
    await ack(db, 1);
    assert.equal(await status(db), 'delivered', 'a late "sent" ack does not undo "delivered"');
    await ack(db, 3);
    assert.equal(await status(db), 'read');
    await ack(db, 2);
    assert.equal(await status(db), 'read', 'a late "delivered" ack does not undo "read"');
    await ack(db, 3);
    assert.equal(await status(db), 'read', 'the same receipt twice changes nothing');
  } finally {
    await db.close();
  }
});

test('a receipt for a message that is not in the outbox changes nothing', async () => {
  const db = await fresh();
  try {
    await db.query(outboxReceiptSql(), ['owner-a', 'wamid-unknown', 'read']);
    assert.equal(await status(db), null);
  } finally {
    await db.close();
  }
});

// The ack carries the message id it refers to. Reading only one of the two names a
// WPPConnect build uses is how a whole day of receipts went missing with nothing logged:
// every ack was dropped before the update, and the outbox simply stayed empty.
test('the ack id is read from either name, and nothing else counts as an id', () => {
  assert.equal(ackMessageId({id: 'true_2010@c.us_3EB0'}), 'true_2010@c.us_3EB0');
  assert.equal(ackMessageId({messageId: 'true_2010@c.us_3EB0'}), 'true_2010@c.us_3EB0');
  assert.equal(ackMessageId({id: 'from-id', messageId: 'from-message-id'}), 'from-id');
  assert.equal(ackMessageId({id: ''}), null);
  assert.equal(ackMessageId({id: '   '}), null);
  assert.equal(ackMessageId({id: 42}), null);
  assert.equal(ackMessageId({ack: 2}), null);
});
