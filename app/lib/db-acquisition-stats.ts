import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

/**
 * Connection acquisition statistics.
 *
 * The question this answers is whether a connection budget is viable on this app: the pool has
 * five connections (database.ts) and long jobs hold them for seconds, so a budget that refuses
 * an acquisition too early would refuse a reception's check-in while the database is healthy.
 * Nothing here refuses anything, and nothing here is shown to a user. It records, aggregates and
 * writes one row per hour per (caller, route) per process.
 *
 * Rules that keep the numbers honest:
 * - A row is a RUNNING ABSOLUTE TOTAL for its hour, keyed (hour, process_hash, caller, route),
 *   written with ON CONFLICT DO UPDATE and never `+`. Reading sums across processes.
 * - The accumulator for an hour is cleared only when the hour rolls over, and the rollover writes
 *   the closing hour's final total BEFORE clearing, so a sample that arrived after the hour's last
 *   in-hour flush is not lost.
 * - A failed write clears nothing.
 * - Percentiles come from fixed histograms, so memory is bounded and the numbers are honest to the
 *   bucket, not to the microsecond.
 * - Nothing in this module throws into its caller: every entry point is wrapped, and a failure
 *   drops the sample and logs at most once a minute.
 */

export type Caller='route'|'job'|'stats';
export type Queryable={query(sql:string,values?:unknown[]):Promise<{rows:unknown[];rowCount?:number|null}>};

const BOUNDS=[10,25,50,75,100,150,200,300,400,500,650,800,1000,1250,1500,2000,3000,5000,8000,12000,20000,30000];
const bucketOf=(ms:number)=>{for(let i=0;i<BOUNDS.length;i++)if(ms<=BOUNDS[i])return i;return BOUNDS.length;};
const percentile=(counts:number[],total:number,p:number)=>{
  if(!total)return null;
  const target=Math.ceil(total*p);
  let seen=0;
  for(let i=0;i<counts.length;i++){seen+=counts[i];if(seen>=target)return i<BOUNDS.length?BOUNDS[i]:BOUNDS[BOUNDS.length-1];}
  return BOUNDS[BOUNDS.length-1];
};

type Bucket={
  hour:number;caller:Caller;route:string;
  waits:number[];holds:number[];count:number;
  over:Record<number,number>;
  saturation:number;poolBusyMs:number;connectErrors:number;
  requestOk:number;request4xx:number;request5xx:number;coldStarts:number;
  authCalls:number;authMs:number[];authErrors:number;
  firstSeen:number;lastSeen:number;flushes:number;maxGapMs:number;lastFlushAt:number;firstFlushAt:number;
  samples:{at:number;wait:number;hold:number|null;total:number|null;idle:number|null;waiting:number|null;cold:boolean}[];
};

const hourOf=(ts:number)=>Math.floor(ts/3600000)*3600000;
const MAX_SAMPLES=20;
const buckets=new Map<string,Bucket>();
const processHash=createHash('sha256').update(`${process.pid}:${Date.now()}:${Math.random()}`).digest('hex').slice(0,16);
const isColdStart=()=>Date.now()-startedAt<60_000;
const startedAt=Date.now();
let lastFlushAt=0;
let lastErrorLog=0;
let pendingFlush=false;

function bucket(hour:number,caller:Caller,route:string,now:number):Bucket{
  const key=`${hour}|${caller}|${route}`;
  let b=buckets.get(key);
  if(!b){
    b={hour,caller,route,waits:[],holds:[],count:0,over:{300:0,500:0,800:0,1200:0,2000:0},saturation:0,poolBusyMs:0,connectErrors:0,requestOk:0,request4xx:0,request5xx:0,coldStarts:0,authCalls:0,authMs:[],authErrors:0,firstSeen:now,lastSeen:now,flushes:0,maxGapMs:0,lastFlushAt:0,firstFlushAt:0,samples:[]};
    buckets.set(key,b);
  }
  return b;
}

const guard=(work:()=>void)=>{try{work();}catch(error){const now=Date.now();if(now-lastErrorLog>60_000){lastErrorLog=now;console.error('acquisition_stats_record_failed',error);}}};

/** One acquisition. `waitMs` is the number a budget would refuse on; `holdMs` is how long the client was held. */
export function recordAcquisition(event:{caller:Caller;route:string;waitMs:number;holdMs?:number|null;outcome:'ok'|'connect_error';poolTotal?:number|null;poolIdle?:number|null;poolWaiting?:number|null;at?:number}){
  guard(()=>{
    // `at` exists for the drill: the recorder otherwise timestamps with the wall clock.
    const now=event.at??Date.now(),hour=hourOf(now);
    const b=bucket(hour,event.caller,event.route,now);
    b.count+=1;b.lastSeen=now;
    if(event.outcome==='connect_error')b.connectErrors+=1;
    const wait=Math.max(0,Math.round(event.waitMs));
    b.waits[bucketOf(wait)]=(b.waits[bucketOf(wait)]??0)+1;
    for(const limit of [300,500,800,1200,2000])if(wait>limit)b.over[limit]+=1;
    if((event.poolWaiting??0)>0){b.saturation+=1;b.poolBusyMs+=Math.min(wait,60_000);}
    if(event.holdMs!==undefined&&event.holdMs!==null){const hold=Math.max(0,Math.round(event.holdMs));b.holds[bucketOf(hold)]=(b.holds[bucketOf(hold)]??0)+1;}
    const cold=isColdStart();
    if(cold)b.coldStarts+=1;
    // Keep only the slowest acquisitions of the hour, so a spike is inspectable without storing
    // every request.
    const sample={at:now,wait,hold:event.holdMs??null,total:event.poolTotal??null,idle:event.poolIdle??null,waiting:event.poolWaiting??null,cold};
    b.samples.push(sample);
    if(b.samples.length>MAX_SAMPLES){b.samples.sort((x,y)=>y.wait-x.wait);b.samples.length=MAX_SAMPLES;}
  });
}

/** The outcome of a request, so a budget's cost can be read against what the request did. */
export function recordRequestOutcome(kind:'ok'|'4xx'|'5xx',route:string){
  guard(()=>{
    const now=Date.now(),b=bucket(hourOf(now),'route',route,now);
    if(kind==='ok')b.requestOk+=1;else if(kind==='4xx')b.request4xx+=1;else b.request5xx+=1;
    b.lastSeen=now;
  });
}

/** The auth leg: how long GoTrue took and whether it answered. */
export function recordAuthCall(ms:number,ok:boolean){
  guard(()=>{
    const now=Date.now(),b=bucket(hourOf(now),'route','auth',now);
    b.authCalls+=1;b.lastSeen=now;
    if(!ok)b.authErrors+=1;
    b.authMs[bucketOf(Math.max(0,Math.round(ms)))]=(b.authMs[bucketOf(Math.max(0,Math.round(ms)))]??0)+1;
  });
}

type Row={hour:Date;process_hash:string;caller:string;route:string;acquisitions:number;wait_p50:number|null;wait_p90:number|null;wait_p99:number|null;wait_max:number|null;hold_p50:number|null;hold_p90:number|null;hold_p99:number|null;hold_max:number|null;over_300:number;over_500:number;over_800:number;over_1200:number;over_2000:number;saturation_events:number;pool_busy_ms:number;connect_errors:number;request_ok:number;request_4xx:number;request_5xx:number;cold_starts:number;auth_calls:number;auth_p50:number|null;auth_p99:number|null;auth_errors:number;first_seen:Date;last_seen:Date;flushes:number;max_flush_gap_ms:number};

const rowFor=(b:Bucket,flushes:number):Row=>({
  hour:new Date(b.hour),process_hash:processHash,caller:b.caller,route:b.route,acquisitions:b.count,
  wait_p50:percentile(b.waits,b.count,0.5),wait_p90:percentile(b.waits,b.count,0.9),wait_p99:percentile(b.waits,b.count,0.99),
  wait_max:b.waits.reduce((m,c,i)=>c>0?BOUNDS[Math.min(i,BOUNDS.length-1)]:m,0),
  hold_p50:percentile(b.holds,b.count,0.5),hold_p90:percentile(b.holds,b.count,0.9),hold_p99:percentile(b.holds,b.count,0.99),
  hold_max:b.holds.reduce((m,c,i)=>c>0?BOUNDS[Math.min(i,BOUNDS.length-1)]:m,0),
  over_300:b.over[300],over_500:b.over[500],over_800:b.over[800],over_1200:b.over[1200],over_2000:b.over[2000],
  saturation_events:b.saturation,pool_busy_ms:Math.round(b.poolBusyMs),connect_errors:b.connectErrors,
  request_ok:b.requestOk,request_4xx:b.request4xx,request_5xx:b.request5xx,cold_starts:b.coldStarts,
  auth_calls:b.authCalls,auth_p50:percentile(b.authMs,b.authCalls,0.5),auth_p99:percentile(b.authMs,b.authCalls,0.99),auth_errors:b.authErrors,
  first_seen:new Date(b.firstSeen),last_seen:new Date(b.lastSeen),flushes,max_flush_gap_ms:b.maxGapMs,
});

const UPSERT=`INSERT INTO gymos.db_acquisition_stats(hour,process_hash,caller,route,acquisitions,wait_p50,wait_p90,wait_p99,wait_max,hold_p50,hold_p90,hold_p99,hold_max,over_300,over_500,over_800,over_1200,over_2000,saturation_events,pool_busy_ms,connect_errors,request_ok,request_4xx,request_5xx,cold_starts,auth_calls,auth_p50,auth_p99,auth_errors,first_seen,last_seen,flushes,max_flush_gap_ms)
VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33)
ON CONFLICT (hour,process_hash,caller,route) DO UPDATE SET
 acquisitions=EXCLUDED.acquisitions,wait_p50=EXCLUDED.wait_p50,wait_p90=EXCLUDED.wait_p90,wait_p99=EXCLUDED.wait_p99,wait_max=EXCLUDED.wait_max,
 hold_p50=EXCLUDED.hold_p50,hold_p90=EXCLUDED.hold_p90,hold_p99=EXCLUDED.hold_p99,hold_max=EXCLUDED.hold_max,
 over_300=EXCLUDED.over_300,over_500=EXCLUDED.over_500,over_800=EXCLUDED.over_800,over_1200=EXCLUDED.over_1200,over_2000=EXCLUDED.over_2000,
 saturation_events=EXCLUDED.saturation_events,pool_busy_ms=EXCLUDED.pool_busy_ms,connect_errors=EXCLUDED.connect_errors,
 request_ok=EXCLUDED.request_ok,request_4xx=EXCLUDED.request_4xx,request_5xx=EXCLUDED.request_5xx,cold_starts=EXCLUDED.cold_starts,
 auth_calls=EXCLUDED.auth_calls,auth_p50=EXCLUDED.auth_p50,auth_p99=EXCLUDED.auth_p99,auth_errors=EXCLUDED.auth_errors,
 last_seen=GREATEST(gymos.db_acquisition_stats.last_seen,EXCLUDED.last_seen),flushes=EXCLUDED.flushes,max_flush_gap_ms=EXCLUDED.max_flush_gap_ms`;

/**
 * Write every bucket. Exported so the drill can drive it directly.
 *
 * Order on rollover: write the closing hour's final total, then clear it, then open the new hour.
 * A failed write clears nothing.
 */
export async function flushAcquisitionStats(client:Queryable,now=Date.now()):Promise<{written:number;closed:number;deleted:number}>{
  const currentHour=hourOf(now);
  let written=0,closed=0,deleted=0;
  for(const [key,b] of [...buckets.entries()]){
    const closing=b.hour<currentHour;
    // Flush continuity includes the hour's edges: the gap from the hour's start to the first
    // flush, and from the last flush to the hour's end. Without them a process that dies at
    // 10:59:30 and restarts at 11:00:10 leaves a tail with no gap between flushes to catch.
    if(!b.firstFlushAt)b.firstFlushAt=now;
    const headGap=b.firstFlushAt-b.hour;
    if(headGap>b.maxGapMs)b.maxGapMs=headGap;
    const gap=b.lastFlushAt?now-b.lastFlushAt:0;
    if(gap>b.maxGapMs&&b.lastFlushAt)b.maxGapMs=gap;
    if(closing){const tailGap=(b.hour+3600000)-(b.lastFlushAt||b.firstFlushAt);if(tailGap>b.maxGapMs)b.maxGapMs=tailGap;}
    const flushes=b.flushes+1;
    const row=rowFor(b,flushes);
    await client.query(UPSERT,[row.hour,row.process_hash,row.caller,row.route,row.acquisitions,row.wait_p50,row.wait_p90,row.wait_p99,row.wait_max,row.hold_p50,row.hold_p90,row.hold_p99,row.hold_max,row.over_300,row.over_500,row.over_800,row.over_1200,row.over_2000,row.saturation_events,row.pool_busy_ms,row.connect_errors,row.request_ok,row.request_4xx,row.request_5xx,row.cold_starts,row.auth_calls,row.auth_p50,row.auth_p99,row.auth_errors,row.first_seen,row.last_seen,row.flushes,row.max_flush_gap_ms]);
    written+=1;
    for(const sample of b.samples.slice(0,MAX_SAMPLES))await client.query('INSERT INTO gymos.db_acquisition_samples(hour,process_hash,caller,route,at,wait_ms,hold_ms,pool_total,pool_idle,pool_waiting,cold_start) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[row.hour,processHash,b.caller,b.route,new Date(sample.at),Math.round(sample.wait),sample.hold===null?null:Math.round(sample.hold),sample.total,sample.idle,sample.waiting,sample.cold]);
    if(closing){
      // The closing total is written above; only now is the accumulator safe to drop.
      buckets.delete(key);closed+=1;
      deleted+=await deleteOld(client,now);
    }else{
      // An in-hour flush keeps the running totals: the row is an absolute total for the hour, so
      // clearing here would make the next flush write only the tail. Only the sample list is
      // cleared, because those rows were just written and would otherwise be written twice.
      b.flushes=flushes;b.lastFlushAt=now;b.samples=[];
    }
  }
  lastFlushAt=now;pendingFlush=false;
  return {written,closed,deleted};
}

async function deleteOld(client:Queryable,now:number){
  const cutoff=new Date(now-7*24*3600000);
  const stats=await client.query('DELETE FROM gymos.db_acquisition_stats WHERE hour<$1',[cutoff]);
  await client.query('DELETE FROM gymos.db_acquisition_samples WHERE hour<$1',[cutoff]);
  return stats.rowCount??0;
}

export const statsPending=()=>buckets.size>0;
export const statsThrottled=()=>Date.now()-lastFlushAt<60_000;
export const statsProcessHash=()=>processHash;

/**
 * Schedule a flush from the request path.
 *
 * `after()` only exists inside a request: database.ts is imported by tests and scripts where it
 * throws, so scheduling is guarded and a script simply leaves the samples in the ring. The flush
 * body has its own catch because `after()` is synchronous while the flush is async: a rejection
 * inside it would otherwise become an unhandled rejection and can take the process down.
 */
export function scheduleAcquisitionFlush(getClient:()=>Promise<Queryable>){
  if(pendingFlush||statsThrottled())return;
  pendingFlush=true;
  const run=async()=>{
    try{
      const client=await getClient();
      await flushAcquisitionStats(client);
    }catch(error){
      pendingFlush=false;
      const now=Date.now();
      if(now-lastErrorLog>60_000){lastErrorLog=now;console.error('acquisition_stats_flush_failed',error);}
    }
  };
  // Loaded through createRequire, not a bare require: `app/` forbids require() (a lint error the
  // gate fails on), and a static import of next/server breaks a plain-node import of this module
  // because Node cannot resolve it outside the bundler. `after()` still registers the flush inside
  // the request scope; a script with no request scope falls through to the catch below.
  try{
    const {after}=createRequire(import.meta.url)('next/server') as {after:(work:()=>Promise<void>)=>void};
    after(run);
  }catch{
    pendingFlush=false;
    void run();
  }
}

/** Test seam. */
export function __resetAcquisitionStats(){buckets.clear();lastFlushAt=0;pendingFlush=false;}

/**
 * The route label attached to request work. Next does not expose the matched route to a module at
 * arbitrary depth, so the default is the pool itself and a route (or its wrapper) labels itself
 * with setAcquisitionRoute. The measurement's first question, whether the pool is the constraint,
 * is answered by the caller and the wait/hold distributions without per-route labels.
 */
let routeLabel='';
const labels=new Map<string,string>();
/**
 * The module that opened the connection, taken from the first stack frame outside this file and
 * database.ts. Next does not expose the matched route to a module at arbitrary depth, but the
 * module that calls getPool() is exactly what the report needs to tell a check-in from a backup,
 * so the label is derived there and cached per frame. A route can still override it with
 * setAcquisitionRoute, and a cron or backup script can set its own.
 */
/** Pure, so the parsing can be tested without a live connection. */
export function labelFromStack(stack:string){
  const frame=stack.split('\n').find(line=>/app[\\/](api|lib|cron|scripts)[\\/]/.test(line)&&!/database\.ts/.test(line)&&!/db-acquisition-stats\.ts/.test(line));
  if(!frame)return 'pool';
  const cached=labels.get(frame);
  if(cached)return cached;
  const match=frame.match(/app[\\/]([\w\-./]+?)(?:\.[cm]?[jt]sx?)?[:)]/)??frame.match(/app[\\/]([\w\-./]+)/);
  const label=((match?.[1]??'pool').replace(/[\\/]+/g,'/').replace(/^app\//,'').replace(/\/route$/,'')).slice(0,80)||'pool';
  labels.set(frame,label);
  return label;
}
export function statsRoute(){
  if(routeLabel)return routeLabel;
  let stack='';
  try{stack=new Error().stack??'';}catch{return 'pool';}
  return labelFromStack(stack);
}
export function setAcquisitionRoute(label:string){routeLabel=label.slice(0,80)||'';}
