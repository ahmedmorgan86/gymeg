import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {__resetAcquisitionStats,flushAcquisitionStats,recordAcquisition,statsProcessHash} from '../app/lib/db-acquisition-stats.ts';

// A real Postgres (PGlite) with the full migration chain applied, which also proves the new
// migration applies cleanly.
let db;
const pool=(target)=>({query:(sql,values)=>target.query(sql,values)});
const HOUR=3600000;
const at=(h,m=0)=>Date.UTC(2026,11,15,h,m);

before(async()=>{db=await bootstrapDb();});
after(async()=>{await db?.close();});

const rows=(hour)=>db.query('SELECT * FROM gymos.db_acquisition_stats WHERE hour=$1 ORDER BY route',[new Date(hour)]).then(r=>r.rows);

test('a flush writes a running absolute total, not an increment',async()=>{
  __resetAcquisitionStats();
  const h=at(10);
  for(let i=0;i<10;i++)recordAcquisition({caller:'route',route:'pool',waitMs:50,holdMs:60,outcome:'ok',at:h});
  await flushAcquisitionStats(pool(db),h+60000);
  let r=await rows(h);
  assert.equal(r.length,1);
  assert.equal(r[0].acquisitions,10);
  for(let i=0;i<15;i++)recordAcquisition({caller:'route',route:'pool',waitMs:120,holdMs:130,outcome:'ok',at:h});
  await flushAcquisitionStats(pool(db),h+120000);
  r=await rows(h);
  assert.equal(r.length,1,'the same row is updated, not a second one');
  assert.equal(r[0].acquisitions,25,'the second flush writes the running total 25, not the 15 new samples');
  assert.equal(r[0].flushes,2);
});

test('rollover writes the closing hour before clearing, so a late sample is kept',async()=>{
  __resetAcquisitionStats();
  const h=at(11);
  recordAcquisition({caller:'route',route:'pool',waitMs:40,outcome:'ok',at:h});
  await flushAcquisitionStats(pool(db),h+60000);
  // A sample that arrives after the hour's last in-hour flush.
  recordAcquisition({caller:'route',route:'pool',waitMs:40,outcome:'ok',at:h});
  await flushAcquisitionStats(pool(db),h+HOUR+5000);
  const r=await rows(h);
  assert.equal(r.length,1);
  assert.equal(r[0].acquisitions,2,'the closing write included the sample that arrived after the last flush');
  // The new hour is a separate bucket.
  recordAcquisition({caller:'route',route:'pool',waitMs:40,outcome:'ok',at:h+HOUR});
  await flushAcquisitionStats(pool(db),h+HOUR+60000);
  const next=await rows(h+HOUR);
  assert.equal(next.length,1);
  assert.equal(next[0].acquisitions,1);
});

test('a failed write clears nothing and the next flush writes the same total',async()=>{
  __resetAcquisitionStats();
  const h=at(12);
  for(let i=0;i<7;i++)recordAcquisition({caller:'route',route:'pool',waitMs:30,outcome:'ok',at:h});
  const failing={query:async()=>{throw new Error('simulated write failure');}};
  await assert.rejects(flushAcquisitionStats(failing,h+60000));
  await flushAcquisitionStats(pool(db),h+120000);
  const r=await rows(h);
  assert.equal(r.length,1);
  assert.equal(r[0].acquisitions,7,'the accumulator survived the failed write');
});

test('rows from two processes sum for the hour',async()=>{
  __resetAcquisitionStats();
  const h=at(13);
  for(let i=0;i<4;i++)recordAcquisition({caller:'route',route:'pool',waitMs:30,outcome:'ok',at:h});
  await flushAcquisitionStats(pool(db),h+60000);
  await db.query("INSERT INTO gymos.db_acquisition_stats(hour,process_hash,caller,route,acquisitions,first_seen,last_seen) VALUES($1,'otherprocess','route','pool',6,$1,$1)",[new Date(h)]);
  const sum=await db.query('SELECT sum(acquisitions)::int AS n FROM gymos.db_acquisition_stats WHERE hour=$1',[new Date(h)]);
  assert.equal(sum.rows[0].n,10);
  assert.notEqual(statsProcessHash(),'otherprocess');
});

test('rows older than seven days are deleted inside the flush',async()=>{
  __resetAcquisitionStats();
  const h=at(14);
  const old=new Date(h-8*24*HOUR);
  await db.query("INSERT INTO gymos.db_acquisition_stats(hour,process_hash,caller,route,acquisitions,first_seen,last_seen) VALUES($1,'old','route','pool',1,$1,$1)",[old]);
  await db.query("INSERT INTO gymos.db_acquisition_samples(hour,process_hash,caller,route,at,wait_ms) VALUES($1,'old','route','pool',$1,5)",[old]);
  recordAcquisition({caller:'route',route:'pool',waitMs:20,outcome:'ok',at:h});
  await flushAcquisitionStats(pool(db),h+60000);
  await flushAcquisitionStats(pool(db),h+HOUR+5000);
  const left=await db.query('SELECT count(*)::int AS n FROM gymos.db_acquisition_stats WHERE hour<$1',[new Date(h-7*24*HOUR)]);
  assert.equal(left.rows[0].n,0);
  const samples=await db.query('SELECT count(*)::int AS n FROM gymos.db_acquisition_samples WHERE hour<$1',[new Date(h-7*24*HOUR)]);
  assert.equal(samples.rows[0].n,0);
});

test('the recorder never throws into its caller',()=>{
  __resetAcquisitionStats();
  assert.doesNotThrow(()=>recordAcquisition({caller:'route',route:'pool',waitMs:Number.NaN,outcome:'ok'}));
  assert.doesNotThrow(()=>recordAcquisition({caller:'route',route:'',waitMs:-5,outcome:'connect_error'}));
});

test('the route label comes from the module that opened the connection, and an explicit label wins',async()=>{
  const {statsRoute,setAcquisitionRoute}=await import('../app/lib/db-acquisition-stats.ts');
  // From a test module there is no app/ frame, so the fallback is honest rather than invented.
  assert.equal(statsRoute(),'pool');
  setAcquisitionRoute('cron/whatsapp');
  assert.equal(statsRoute(),'cron/whatsapp');
  setAcquisitionRoute('');
  assert.equal(statsRoute(),'pool');
});

test('the module label is parsed from a real-shaped stack, and database.ts itself is skipped',async()=>{
  const {labelFromStack}=await import('../app/lib/db-acquisition-stats.ts');
  const workspace='Error\n    at Pool.connect (/app/app/lib/database.ts:120:9)\n    at readEntitySpace (/app/app/lib/entity-store.ts:14:24)\n    at async POST (/app/app/api/workspace/route.ts:26:18)';
  assert.equal(labelFromStack(workspace),'lib/entity-store');
  const cron='Error\n    at Pool.connect (/app/app/lib/database.ts:120:9)\n    at run (/app/app/api/cron/whatsapp/route.ts:72:20)';
  assert.equal(labelFromStack(cron),'api/cron/whatsapp');
  assert.equal(labelFromStack('Error\n    at Object.<anonymous> (/app/node_modules/pg/lib/pool.js:1:1)'),'pool');
});

test('a fractional wait is written as a whole number instead of failing the flush',async()=>{
  // performance.now() is a float, and pool_busy_ms / wait_ms / hold_ms are integer columns. Before
  // 16 Dec 2026 the upsert died with 22P02 every minute and no stats row was ever written, which
  // looked like a quiet log line rather than a broken meter.
  __resetAcquisitionStats();
  const h=at(13);
  recordAcquisition({caller:'route',route:'pool-fractional',waitMs:12.7,holdMs:3.4,outcome:'ok',at:h});
  recordAcquisition({caller:'route',route:'pool-fractional',waitMs:0.5,holdMs:null,outcome:'ok',at:h});
  await flushAcquisitionStats(pool(db),h+60000);
  const r=(await rows(h)).filter(row=>row.route==='pool-fractional');
  assert.equal(r.length,1,'the flush wrote its row');
  assert.equal(Number.isInteger(r[0].pool_busy_ms),true,'pool_busy_ms lands as an integer');
  assert.equal(Number.isInteger(r[0].pool_busy_ms),true,'pool_busy_ms is an integer column');
  const samples=await db.query("SELECT wait_ms,hold_ms FROM gymos.db_acquisition_samples WHERE hour=$1 AND route='pool-fractional' ORDER BY wait_ms DESC",[new Date(h)]);
  assert.equal(samples.rows.length,2);
  for(const sample of samples.rows){
    assert.equal(Number.isInteger(sample.wait_ms),true,'wait_ms is an integer');
    if(sample.hold_ms!==null) assert.equal(Number.isInteger(sample.hold_ms),true,'hold_ms is an integer when present');
  }
  assert.equal(samples.rows[0].wait_ms,13,'12.7 is stored as 13');
  assert.equal(samples.rows[0].hold_ms,3,'3.4 is stored as 3, and it used to fail the whole flush');
});
