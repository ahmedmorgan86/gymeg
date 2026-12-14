import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {drainWriteQueue,enqueueWrite,isReadStatement,withMirrorRead,FailoverReadOnly} from '../app/lib/failover.ts';

// Two real Postgres databases (PGlite is Postgres compiled to WASM): one plays the primary,
// one plays the mirror. The mirror is a full copy of the schema, exactly like production's.
const asPool=(db,{failOn}={})=>({connect:async()=>({query:async(sql,values)=>{
  if(failOn&&failOn.test(sql))throw new Error('simulated mirror failure');
  return db.query(sql,values);
},release(){}})});

async function twoDatabases(){
  const primary=await bootstrapDb();
  const mirror=await bootstrapDb();
  return {primary,mirror};
}
const target='CREATE TABLE IF NOT EXISTS gymos.failover_probe(id text PRIMARY KEY,note text)';

test('a queued unit is applied to the primary, in order, exactly once',async()=>{
  const {primary,mirror}=await twoDatabases();
  await primary.exec(target);
  await mirror.exec(target);
  const mirrorPool=asPool(mirror),primaryPool=asPool(primary);
  await enqueueWrite('owner-a','attendance.checkin',[{sql:'INSERT INTO gymos.failover_probe(id,note) VALUES($1,$2)',values:['c1','first']}],mirrorPool);
  await enqueueWrite('owner-a','attendance.checkin',[{sql:'INSERT INTO gymos.failover_probe(id,note) VALUES($1,$2)',values:['c2','second']}],mirrorPool);
  const first=await drainWriteQueue(primaryPool,mirrorPool);
  assert.equal(first.applied,2);
  assert.equal(first.pending,0);
  const rows=await primary.query('SELECT id,note FROM gymos.failover_probe ORDER BY id');
  assert.deepEqual(rows.rows.map(r=>r.id),['c1','c2']);
  const queue=await mirror.query("SELECT state FROM gymos.failover_write_queue ORDER BY seq");
  assert.deepEqual(queue.rows.map(r=>r.state),['applied','applied']);
  // A second pass has nothing to do and must not re-apply anything.
  const second=await drainWriteQueue(primaryPool,mirrorPool);
  assert.equal(second.applied,0);
  assert.equal((await primary.query('SELECT count(*)::int AS n FROM gymos.failover_probe')).rows[0].n,2);
});

test('a crash between COMMIT and marking the queue row applied replays nothing',async()=>{
  const {primary,mirror}=await twoDatabases();
  await primary.exec(target);
  await mirror.exec(target);
  await enqueueWrite('owner-b','payment.record',[{sql:'INSERT INTO gymos.failover_probe(id,note) VALUES($1,$2)',values:['p1','paid']}],asPool(mirror));
  // The unit lands on the primary, then the mirror refuses the bookkeeping update: this is
  // the window where the process could die.
  const crashed=await drainWriteQueue(asPool(primary),asPool(mirror,{failOn:/UPDATE gymos\.failover_write_queue SET state='applied',applied_at=now\(\),attempts/}));
  assert.equal(crashed.applied,1);
  assert.equal((await primary.query('SELECT count(*)::int AS n FROM gymos.failover_probe')).rows[0].n,1);
  assert.equal((await mirror.query("SELECT state FROM gymos.failover_write_queue")).rows[0].state,'pending');
  // The next pass finds the claim in the primary ledger and only marks the row applied.
  const retry=await drainWriteQueue(asPool(primary),asPool(mirror));
  assert.equal(retry.applied,0);
  assert.equal(retry.skipped,1);
  assert.equal((await primary.query('SELECT count(*)::int AS n FROM gymos.failover_probe')).rows[0].n,1,'no duplicate row');
  assert.equal((await mirror.query("SELECT state FROM gymos.failover_write_queue")).rows[0].state,'applied');
});

test('the first failing unit stops the drain so order is never broken',async()=>{
  const {primary,mirror}=await twoDatabases();
  await primary.exec(target);
  await mirror.exec(target);
  const mirrorPool=asPool(mirror);
  await enqueueWrite('owner-c','broken',[{sql:'INSERT INTO gymos.failover_probe(id,note) VALUES($1,$2)',values:['x1','ok']},{sql:'INSERT INTO gymos.no_such_table(id) VALUES($1)',values:['x']}],mirrorPool);
  await enqueueWrite('owner-c','after',[{sql:'INSERT INTO gymos.failover_probe(id,note) VALUES($1,$2)',values:['x2','later']}],mirrorPool);
  const report=await drainWriteQueue(asPool(primary),mirrorPool);
  assert.equal(report.applied,0);
  assert.ok(report.stopped,'the drain reports what stopped it');
  assert.equal(report.stopped.unit,'broken');
  const rows=await primary.query('SELECT id FROM gymos.failover_probe');
  assert.equal(rows.rows.length,0,'the failed unit rolled back and the later unit did not overtake it');
  const attempts=(await mirror.query('SELECT attempts,last_error FROM gymos.failover_write_queue ORDER BY seq')).rows[0];
  assert.equal(attempts.attempts,1);
  assert.match(attempts.last_error,/no_such_table/);
});

test('a read-only mirror serves reads and refuses writes',async()=>{
  const {mirror}=await twoDatabases();
  await mirror.exec(target);
  await mirror.exec("INSERT INTO gymos.failover_probe(id,note) VALUES('r1','read me')");
  const mirrorPool=asPool(mirror);
  const read=await withMirrorRead('owner-d',async client=>(await client.query('SELECT note FROM gymos.failover_probe WHERE id=$1',['r1'])).rows[0],mirrorPool);
  assert.equal(read.note,'read me');
  await assert.rejects(
    withMirrorRead('owner-d',async client=>client.query("INSERT INTO gymos.failover_probe(id,note) VALUES('r2','nope')"),mirrorPool),
    (error)=>error instanceof FailoverReadOnly&&error.code==='failoverReadOnly');
  assert.equal((await mirror.query('SELECT count(*)::int AS n FROM gymos.failover_probe')).rows[0].n,1,'nothing was written to the mirror');
});

test('statement classification separates reads from writes',()=>{
  for(const sql of ['SELECT 1','  /* c */ select * from gymos.gym_states','SHOW statement_timeout','EXPLAIN SELECT 1','WITH x AS (SELECT 1) SELECT * FROM x'])assert.equal(isReadStatement(sql),true,sql);
  for(const sql of ['INSERT INTO t VALUES(1)','UPDATE t SET a=1','WITH x AS (SELECT 1) DELETE FROM t','ALTER TABLE t ADD COLUMN a int','BEGIN','SET TRANSACTION READ ONLY'])assert.equal(isReadStatement(sql),false,sql);
});
