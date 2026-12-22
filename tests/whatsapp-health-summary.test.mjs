import {test,after} from 'node:test';import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {WHATSAPP_OUTBOX_SQL,whatsappHealth} from '../app/lib/whatsapp-health-summary.ts';
// The block /api/health publishes for the WhatsApp watchdog, over the REAL migrations.
// Synthetic rows only; no member, phone number or message body is involved.
const db=await bootstrapDb();
after(()=>db.close());
const MIN=60_000;
const iso=ms=>new Date(ms).toISOString();
const at=ago=>iso(Date.now()-ago*MIN);

async function club(owner,{wpp=true}={}){
  await db.query('DELETE FROM gymos.whatsapp_outbox WHERE owner_id=$1',[owner]);
  await db.query('DELETE FROM gymos.whatsapp_provider_connections WHERE owner_id=$1',[owner]);
  await db.query('DELETE FROM gymos.gym_states WHERE user_id=$1',[owner]);
  await db.query('INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,1,$3)',[owner,'{}',new Date().toISOString()]);
  if(wpp)await db.query("INSERT INTO gymos.whatsapp_provider_connections(owner_id,branch,provider,session_id,status) VALUES($1,'main','wppconnect','s-'||$1,'CONNECTED')",[owner]);
}
async function message(owner,id,{status='pending',scheduledAgo=0,sentAgo=null}={}){
  await db.query('INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,payload,scheduled_at,sent_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [owner,id,'main','m1','r1',id,status,JSON.stringify({text:'x'}),at(scheduledAgo),sentAgo===null?null:at(sentAgo)]);
}
const summary=async()=>(await db.query(WHATSAPP_OUTBOX_SQL)).rows[0];

test('due-but-unsent counts only past-due pending reminders, for clubs on WPPConnect',async()=>{
  await club('club-a');await club('club-b',{wpp:false});
  await message('club-a','a1',{scheduledAgo:90});
  await message('club-a','a2',{scheduledAgo:30});
  await message('club-a','a3',{scheduledAgo:-60});          // due in the future: not counted
  await message('club-a','a4',{status:'sent',sentAgo:45});
  await message('club-a','a5',{status:'sent',sentAgo:60*24*3});
  await message('club-b','b1',{scheduledAgo:120});           // no WPPConnect session: excluded
  const s=await summary();
  assert.equal(Number(s.pending_due),2);
  assert.equal(Number(s.sent_24h),1,'only the send inside 24 hours counts');
  assert.equal(s.oldest_pending_minutes,90,'oldest due reminder is 90 minutes old');
  assert.ok(s.last_sent_at,'last_sent_at is reported');
});

test('an idle club reports zero due and a null oldest',async()=>{
  // the aggregate is global, so clear the previous test's clubs first
  await db.query('DELETE FROM gymos.whatsapp_outbox');
  await db.query('DELETE FROM gymos.whatsapp_provider_connections');
  await club('club-c');
  await message('club-c','c1',{status:'sent',sentAgo:10});
  const s=await summary();
  assert.equal(Number(s.pending_due),0);
  assert.equal(s.oldest_pending_minutes,null);
});

test('the published block is flat, aggregate and complete',async()=>{
  const block=whatsappHealth(
    {name:'whatsapp',last_status:'ok',last_finished_at:'2026-12-16T13:00:00.000Z',last_started_at:'2026-12-16T12:59:58.000Z',last_source:'vm',last_sent:0,age_seconds:3600,recent:[]},
    {pending_due:3,oldest_pending_minutes:75,last_sent_at:'2026-12-16T12:30:00.000Z',sent_24h:12},
  );
  assert.deepEqual(block,{
    last_run_at:'2026-12-16T13:00:00.000Z',
    last_run_status:'ok',
    last_run_source:'vm',
    last_run_age_seconds:3600,
    last_sent:0,
    outbox_last_sent_at:'2026-12-16T12:30:00.000Z',
    outbox_sent_24h:12,
    pending_due:3,
    oldest_pending_minutes:75,
    // added with the pull probe: the block now says how often the worker pulled and whether
    // sending is stuck. Work is due and the last send was six days ago, so it says degraded.
    last_pull_at:null,
    pull_count_1h:0,
    pull_age_seconds:null,
    send_state:'degraded',
  });
  // a database that has never run the job still answers with a shape the watchdog can read
  const empty=whatsappHealth(null,null);
  assert.equal(empty.last_run_at,null);
  assert.equal(empty.last_run_age_seconds,null);
  assert.equal(empty.pending_due,0);
  assert.equal(empty.outbox_last_sent_at,null);
  assert.equal(empty.last_pull_at,null);
  assert.equal(empty.pull_count_1h,0);
  assert.equal(empty.send_state,'unknown','nothing is due and the probe has never run, so it cannot say ok');
});
