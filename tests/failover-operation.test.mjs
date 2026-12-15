import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {drainWriteQueue,enqueueOperation,resetFailoverState,setOperationReplayer} from '../app/lib/failover.ts';
import {replayEnvelope} from '../app/lib/workspace-replay.ts';
import {keepOrQueue} from '../app/lib/workspace-write.ts';
import {emptyState,applyOperation} from '../app/lib/domain.ts';

// The queue carries club OPERATIONS, not state documents: the state is versioned, so a captured
// document replayed later would conflict or overwrite whatever happened in between. These cases
// are the ones that decide whether that design is real.
const asPool=(db,{failOn}={})=>({connect:async()=>({query:async(sql,values)=>{
  if(failOn&&failOn.test(sql))throw new Error('simulated mirror failure');
  return db.query(sql,values);
},release(){}})});

const OWNER='owner-a';
let primary,mirror,primaryPool,mirrorPool;

const buildState=()=>{
  let s=emptyState();
  s=applyOperation(s,{type:'member.save',branch:'main',name:'عضو اختبار',phone:'01000000001',joined:'2026-03-01',expires:'2026-12-31'},'2026-03-01T09:00:00.000Z','QA',()=>crypto.randomUUID());
  const member=s.members.at(-1);
  s=applyOperation(s,{type:'plan.save',branch:'main',name:'باقة',days:30,visits:null,minor:10000},'2026-03-01T09:00:00.000Z','QA',()=>crypto.randomUUID());
  s=applyOperation(s,{type:'plan.assign',branch:'main',id:member.id,plan:s.plans.at(-1).id,start:'2026-03-01',due:'2026-12-31',paid:0,method:'cash',startMode:'replaceCurrent',confirmReplace:true},'2026-03-01T09:00:00.000Z','QA',()=>crypto.randomUUID());
  return {state:s,member:member.id};
};

const writeState=async(target,state,revision)=>{
  await target.query("INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,$3,now()) ON CONFLICT (user_id) DO UPDATE SET payload=$2,revision=$3,updated_at=now()",[OWNER,JSON.stringify(state),revision]);
};
const readState=async()=>{
  const row=(await primary.query('SELECT payload,revision FROM gymos.gym_states WHERE user_id=$1',[OWNER])).rows[0];
  return {state:JSON.parse(row.payload),revision:Number(row.revision)};
};
const reader=async()=>readState();
const persist=async(_client,owner,current,next)=>{
  const r=await primary.query('UPDATE gymos.gym_states SET payload=$2, revision=revision+1, updated_at=now() WHERE user_id=$1 AND revision=$3 RETURNING revision',[owner,JSON.stringify(next),current.revision]);
  return (r.rows?.length??0)>0;
};
setOperationReplayer((client,row)=>replayEnvelope(client,row,{read:reader,persist}));
const envelope=(operation,requestId='req-1',at='2026-03-15T10:00:00.000Z')=>({owner:OWNER,requestId,actorId:'user-1',actorName:'QA',at,operation});

before(async()=>{
  primary=await bootstrapDb();
  mirror=await bootstrapDb();
  primaryPool=asPool(primary);
  mirrorPool=asPool(mirror);
  resetFailoverState();
});
after(async()=>{await primary?.close();await mirror?.close();});

test('a queued check-in lands once, at the time it happened, and a second drain applies nothing',async()=>{
  const {state,member}=buildState();
  await writeState(primary,state,0);
  const at='2026-03-15T10:00:00.000Z';
  await enqueueOperation(envelope({type:'visit.checkin',branch:'main',member},'req-checkin',at),mirrorPool);
  const first=await drainWriteQueue(primaryPool,mirrorPool);
  assert.equal(first.applied,1,'the queued check-in was not applied');
  const afterFirst=await readState();
  assert.equal(afterFirst.state.visits.length,1,'expected exactly one visit');
  assert.equal(afterFirst.state.visits[0].at,at,'the visit did not keep the time it happened');
  assert.equal(afterFirst.revision,1);
  assert.ok(afterFirst.state.receipts.some(r=>r.id==='user-1:req-checkin'),'the receipt was not written');
  const second=await drainWriteQueue(primaryPool,mirrorPool);
  assert.equal(second.applied,0,'a second drain applied the unit again');
  assert.equal(second.skipped,1,'a second drain did not report the unit as already claimed');
  assert.equal((await readState()).state.visits.length,1,'the second drain added a second visit');
});

test('a crash between COMMIT and the bookkeeping replays nothing',async()=>{
  const {state,member}=buildState();
  await writeState(primary,state,0);
  await enqueueOperation(envelope({type:'visit.checkin',branch:'main',member},'req-crash','2026-03-15T11:00:00.000Z'),mirrorPool);
  // The mirror refuses the bookkeeping update, which is the state a process killed after COMMIT leaves.
  const lossyMirror=asPool(mirror,{failOn:/UPDATE gymos\.failover_write_queue SET state='applied'/});
  const first=await drainWriteQueue(primaryPool,lossyMirror);
  assert.equal(first.applied,1);
  const recovered=await drainWriteQueue(primaryPool,mirrorPool);
  assert.equal(recovered.applied,0,'the recovery drain applied the unit a second time');
  assert.equal(recovered.skipped,1,'the recovery drain did not find the claim');
  const final=await readState();
  assert.equal(final.state.visits.length,1,'the crash path produced two visits');
});

test('a queued operation replays on top of a state that moved while the primary was down',async()=>{
  const {state,member}=buildState();
  await writeState(primary,state,0);
  await enqueueOperation(envelope({type:'visit.checkin',branch:'main',member},'req-moved','2026-03-15T12:00:00.000Z'),mirrorPool);
  // Something else wrote to the club while the primary was down: the queued unit must land on top.
  const moved=applyOperation(state,{type:'member.save',branch:'main',name:'عضو تاني',phone:'01000000002',joined:'2026-03-02',expires:'2026-12-31'},'2026-03-02T09:00:00.000Z','QA',()=>crypto.randomUUID());
  await writeState(primary,moved,1);
  const report=await drainWriteQueue(primaryPool,mirrorPool);
  assert.equal(report.applied,1,'the queued unit did not land after the revision moved');
  const final=await readState();
  assert.equal(final.state.members.length,2,'the write that happened during the outage was lost');
  assert.equal(final.state.visits.length,1,'the queued check-in did not land');
  assert.equal(final.revision,2,'the revision did not advance exactly once');
});

test('the replay itself refuses to apply a unit twice',async()=>{
  const {state,member}=buildState();
  await writeState(primary,state,0);
  const env=envelope({type:'visit.checkin',branch:'main',member},'req-direct','2026-03-15T13:00:00.000Z');
  const client={query:(sql,values)=>primary.query(sql,values),release(){}};
  assert.equal(await replayEnvelope(client,{id:crypto.randomUUID(),owner_id:OWNER,operation:env},{read:reader,persist}),'applied');
  assert.equal(await replayEnvelope(client,{id:crypto.randomUUID(),owner_id:OWNER,operation:env},{read:reader,persist}),'skipped');
  assert.equal((await readState()).state.visits.length,1,'the same envelope was applied twice');
});

test('money and messages are never queued',async()=>{
  const before=(await mirror.query("SELECT count(*)::int AS n FROM gymos.failover_write_queue")).rows[0].n;
  const outcome=await keepOrQueue(envelope({type:'payment.gateway.save',branch:'main'},'req-money'),async()=>true);
  assert.deepEqual(outcome,{refused:'notQueueable'});
  const after=(await mirror.query("SELECT count(*)::int AS n FROM gymos.failover_write_queue")).rows[0].n;
  assert.equal(after,before,'a payment operation reached the queue');
});
