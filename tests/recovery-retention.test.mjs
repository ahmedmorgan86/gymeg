import {test,after} from 'node:test';import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {recoveryBudgetBytes,RECOVERY_BUDGET_FLOOR_BYTES,RECOVERY_MAX_AGE_DAYS} from '../app/lib/recovery-retention.ts';
// Retention for pre-restore recovery snapshots, over the REAL migrations in PGlite.
// Synthetic rows only. Proves the policy, the cascade and the owner boundary.
const db=await bootstrapDb();
after(()=>db.close());
const OWNER='owner-a',OTHER='owner-b';
const DAY=86_400_000;
const iso=ms=>new Date(ms).toISOString();

async function seedClub(owner,{stateBytes=2000,photos=2}={}){
  await db.query('DELETE FROM gymos.gym_recovery WHERE owner_id=$1',[owner]);
  await db.query('DELETE FROM gymos.gym_photos WHERE owner_id=$1',[owner]);
  await db.query('DELETE FROM gymos.gym_states WHERE user_id=$1',[owner]);
  await db.query('INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,1,$3)',[owner,'s'.repeat(stateBytes),new Date().toISOString()]);
  for(let i=0;i<photos;i++)await db.query('INSERT INTO gymos.gym_photos(owner_id,member_id,content) VALUES($1,$2,$3)',[owner,'m'+i,'data:image/webp;base64,'+'P'.repeat(400)]);
}
async function addSet(owner,id,{bytes=1000,ageDays=0,photos=1}={}){
  await db.query('INSERT INTO gymos.gym_recovery(id,owner_id,payload,created_at) VALUES($1,$2,$3,$4)',[id,owner,'r'.repeat(bytes),iso(Date.now()-ageDays*DAY)]);
  for(let i=0;i<photos;i++)await db.query('INSERT INTO gymos.gym_recovery_photos(recovery_id,owner_id,member_id,content) VALUES($1,$2,$3,$4)',[id,owner,'p'+i,'data:image/webp;base64,'+'Q'.repeat(200)]);
}
const ids=async owner=>(await db.query('SELECT id FROM gymos.gym_recovery WHERE owner_id=$1 ORDER BY created_at DESC,id DESC',[owner])).rows.map(r=>r.id);
const photoIds=async rid=>(await db.query('SELECT count(*)::int AS n FROM gymos.gym_recovery_photos WHERE recovery_id=$1',[rid])).rows[0].n;
const prune=(owner,keep,budget,age=RECOVERY_MAX_AGE_DAYS)=>db.query('SELECT gymos.prune_recovery_sets($1,$2,$3,$4) AS removed',[owner,keep,budget,age]).then(r=>Number(r.rows[0].removed));

test('the budget keeps the newest sets and drops the oldest, photos included',async()=>{
  await seedClub(OWNER);await seedClub(OTHER);
  for(const id of ['r1','r2','r3','r4'])await addSet(OWNER,id,{bytes:1000,ageDays:{r1:3,r2:2,r3:1,r4:0}[id]});
  await addSet(OTHER,'o1',{bytes:1000,ageDays:5});
  // four sets of ~1200 bytes each; a 2600-byte budget keeps two
  const removed=await prune(OWNER,'r4',2600);
  assert.equal(removed,2);
  assert.deepEqual(await ids(OWNER),['r4','r3']);
  assert.equal(await photoIds('r1'),0,'pruned set loses its photos by cascade');
  assert.equal(await photoIds('r3'),1,'kept set keeps its photos');
  assert.deepEqual(await ids(OTHER),['o1'],'another owner is untouched');
});

test('the newest set survives even when it alone exceeds the budget',async()=>{
  await seedClub(OWNER);
  for(const id of ['r1','r2'])await addSet(OWNER,id,{bytes:5000,ageDays:{r1:2,r2:0}[id]});
  const removed=await prune(OWNER,'r2',1);
  assert.equal(removed,1);
  assert.deepEqual(await ids(OWNER),['r2']);
});

test('a set past the age ceiling goes even when the budget has room, but never the newest',async()=>{
  await seedClub(OWNER);
  await addSet(OWNER,'old',{bytes:100,ageDays:120});
  await addSet(OWNER,'recent',{bytes:100,ageDays:1});
  await addSet(OWNER,'ancient',{bytes:100,ageDays:400});
  const removed=await prune(OWNER,'recent',10_000_000,90);
  assert.equal(removed,2);
  assert.deepEqual(await ids(OWNER),['recent']);
  // the newest is kept even when it is itself past the ceiling
  await seedClub(OWNER);
  await addSet(OWNER,'only',{bytes:100,ageDays:365});
  assert.equal(await prune(OWNER,'only',10_000_000,90),0);
  assert.deepEqual(await ids(OWNER),['only']);
});

test('a created_at that is not an ISO timestamp is never aged out on a guess',async()=>{
  await seedClub(OWNER);
  await db.query("INSERT INTO gymos.gym_recovery(id,owner_id,payload,created_at) VALUES('weird',$1,'x','not-a-date')",[OWNER]);
  await addSet(OWNER,'fresh',{bytes:100,ageDays:0});
  assert.equal(await prune(OWNER,'fresh',10_000_000,90),0);
});

test('the age sweep keeps each owner\'s newest and removes the older expired sets',async()=>{
  await seedClub(OWNER);await seedClub(OTHER);
  await addSet(OWNER,'a-old',{bytes:100,ageDays:200});
  await addSet(OWNER,'a-new',{bytes:100,ageDays:100});
  await addSet(OTHER,'b-old',{bytes:100,ageDays:200});
  await addSet(OTHER,'b-new',{bytes:100,ageDays:1});
  const removed=Number((await db.query('SELECT gymos.cleanup_expired_recovery(90) AS removed')).rows[0].removed);
  assert.equal(removed,2);
  assert.deepEqual(await ids(OWNER),['a-new']);
  assert.deepEqual(await ids(OTHER),['b-new']);
});

test('the schedule is installed on the same disabled 15-minute cadence as its siblings',async()=>{
  const job=(await db.query("SELECT schedule,active FROM cron.job WHERE jobname='gymos-recovery-cleanup'")).rows[0];
  assert.ok(job,'the cleanup job exists');
  assert.equal(job.schedule,'*/15 * * * *');
  assert.equal(job.active,false,'installed disabled, like the two sibling cleanups');
});

test('the budget floor is 32 MiB and doubles the live workspace',()=>{
  assert.equal(recoveryBudgetBytes(0),RECOVERY_BUDGET_FLOOR_BYTES);
  assert.equal(recoveryBudgetBytes(5_000_000),RECOVERY_BUDGET_FLOOR_BYTES);
  assert.equal(recoveryBudgetBytes(100_000_000),200_000_000);
});
