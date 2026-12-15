import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {
  lastSentByRuleForThread,
  markReplyResult,
  recordReplyQueued,
} from '../app/lib/whatsapp-reply-ledger.ts';

// A real Postgres (PGlite) with the full migration chain applied, which also proves the new
// migration applies cleanly. The cooldown truth lives in this table, so it is tested here rather
// than through source assertions.
const OWNER='tenant-cooldown';
const BRANCH='main';
const INBOX='11111111-1111-4111-8111-111111111111';

let db;
const pool=(target)=>({query:(sql,values)=>target.query(sql,values)});
const queued=(outboxId,ruleId,intent='sales')=>recordReplyQueued(pool(db),{ownerId:OWNER,branch:BRANCH,outboxId,inboxId:INBOX,ruleId,intent});

before(async()=>{
  db=await bootstrapDb();
  await db.exec("SELECT set_config('app.messaging_worker','1',false)");
});
after(async()=>{await db?.close();});

test('a failed send leaves no cooldown behind, a sent one starts it',async()=>{
  await queued('outbox-failed','router-sales-ar');
  await markReplyResult(pool(db),{ownerId:OWNER,outboxId:'outbox-failed',status:'failed',errorCode:'wpp_400'});
  assert.deepEqual(await lastSentByRuleForThread(pool(db),OWNER,BRANCH,INBOX),{},'a rejected reply must not mute the thread');

  await queued('outbox-sent','router-support-ar','support');
  const inboxId=await markReplyResult(pool(db),{ownerId:OWNER,outboxId:'outbox-sent',status:'sent'});
  assert.equal(inboxId,INBOX);
  const last=await lastSentByRuleForThread(pool(db),OWNER,BRANCH,INBOX);
  assert.ok(last['router-support-ar'],'the accepted send is the one the cooldown reads');
  assert.equal(last['router-sales-ar'],undefined,'the failed sales reply is still not a cooldown');

  // A reply from another rule does not overwrite the first rule's timestamp.
  await queued('outbox-sent-2','router-booking-ar','booking');
  await markReplyResult(pool(db),{ownerId:OWNER,outboxId:'outbox-sent-2',status:'sent'});
  const both=await lastSentByRuleForThread(pool(db),OWNER,BRANCH,INBOX);
  assert.ok(both['router-support-ar']&&both['router-booking-ar']);
});

test('one reply is one ledger row, even if the webhook is redelivered',async()=>{
  await queued('outbox-dup','router-sales-ar');
  await queued('outbox-dup','router-sales-ar');
  const count=await db.query('SELECT count(*)::int AS n FROM gymos.whatsapp_auto_reply_sends WHERE owner_id=$1 AND outbox_id=$2',[OWNER,'outbox-dup']);
  assert.equal(count.rows[0].n,1);
});

test('another thread’s reply is not read as this thread’s cooldown',async()=>{
  await queued('outbox-other','router-sales-ar');
  await markReplyResult(pool(db),{ownerId:OWNER,outboxId:'outbox-other',status:'sent'});
  const other='22222222-2222-4222-8222-222222222222';
  const last=await lastSentByRuleForThread(pool(db),OWNER,BRANCH,other);
  assert.deepEqual(last,{});
});

test('a second club cannot read the ledger, and the app role only sees its own rows',async()=>{
  const other='tenant-other-club';
  await recordReplyQueued(pool(db),{ownerId:other,branch:BRANCH,outboxId:'outbox-other-club',inboxId:INBOX,ruleId:'router-sales-ar',intent:'sales'});
  // A club session, not the messaging worker: the worker flag is what lets the policy read every
  // owner's rows, so it is cleared for the duration of the read.
  const asClub=async(owner)=>{
    await db.exec("SELECT set_config('app.messaging_worker','0',false);SET ROLE gymos_app");
    try{
      await db.exec(`SELECT set_config('app.gym_owner','${owner}',false)`);
      const r=await db.query('SELECT owner_id FROM gymos.whatsapp_auto_reply_sends ORDER BY owner_id');
      return r.rows.map((row)=>row.owner_id);
    }finally{
      await db.exec("SELECT set_config('app.gym_owner','',false);RESET ROLE;SELECT set_config('app.messaging_worker','1',false)");
    }
  };
  const mine=await asClub(OWNER);
  assert.ok(mine.length>0,'the club reads its own rows');
  assert.ok(mine.every((owner)=>owner===OWNER),'and nothing else');
  const theirs=await asClub(other);
  assert.ok(theirs.every((owner)=>owner===other),'the other club reads only its own');
});
