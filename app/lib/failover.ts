import {Pool} from 'pg';
import {databaseSecurityConfig} from './db-config.ts';
import type {MirrorNotice} from './mirror-notice.ts';

/**
 * Failover data path.
 *
 * Production Postgres (Supabase) is the primary. A second free Supabase project holds a
 * copy of it, refreshed every 15 minutes (docs/ops/database-mirror.md). When the primary
 * cannot be reached this layer does two things instead of failing the request:
 *
 *   1. Reads run against the mirror, inside a READ ONLY transaction. A write attempted in
 *      that transaction is refused by Postgres itself (SQLSTATE 25006), so a stale mirror
 *      can never accept a change.
 *   2. Writes that the caller registers as a replayable unit are stored in the mirror's
 *      queue and applied to the primary, in order, when it comes back.
 *
 * Everything here is off unless GYMOS_FAILOVER=1 and GYMOS_FAILOVER_MIRROR_URL is set, so
 * shipping the code does not change how production behaves today.
 */

export type Queryable={query(sql:string,values?:unknown[]):Promise<{rows:unknown[];rowCount?:number|null}>};
export type ClientLike=Queryable&{release():void};
export type PoolLike={connect():Promise<ClientLike>};
export type Statement={sql:string;values?:unknown[]};

const enabled=()=>process.env.GYMOS_FAILOVER==='1'||process.env.GYMOS_FAILOVER==='on';
const mirrorUrl=()=>process.env.GYMOS_FAILOVER_MIRROR_URL??'';
const cooldownMs=()=>{const n=Number(process.env.GYMOS_FAILOVER_COOLDOWN_MS??15000);return Number.isFinite(n)&&n>=0?n:15000;};
const probeTimeoutMs=()=>{const n=Number(process.env.GYMOS_FAILOVER_PROBE_TIMEOUT_MS??3000);return Number.isFinite(n)&&n>0?n:3000;};
const maxUnitBytes=()=>{const n=Number(process.env.GYMOS_FAILOVER_UNIT_MAX_BYTES??262144);return Number.isFinite(n)&&n>0?n:262144;};

export const failoverEnabled=()=>enabled()&&mirrorUrl().length>0;
export const failoverAvailable=()=>failoverEnabled();

/** Why the primary is considered unreachable, for the status endpoint. */
export type PrimaryState='up'|'down';
const breaker={state:'up' as PrimaryState,downSince:0,failures:0,retryAt:0,lastError:''};

export function primaryDown(){
  if(!failoverEnabled())return false;
  if(breaker.state!=='down')return false;
  // Half-open: once the cooldown has passed the next caller tries the primary again.
  if(Date.now()>=breaker.retryAt){breaker.state='up';breaker.failures=0;return false;}
  return true;
}
export function notePrimarySuccess(){
  const wasDown=breaker.state!=='up'||breaker.failures>0;
  if(wasDown){breaker.state='up';breaker.failures=0;breaker.retryAt=0;breaker.lastError='';}
  if(wasDown)void drainAfterRecovery();
}
let draining=false;
/**
 * Replay as soon as the primary answers again. A serverless instance can be frozen mid-way,
 * which is why the queue is idempotent and every later request retries: a partial drain
 * loses nothing, and a repeated one applies nothing twice.
 */
async function drainAfterRecovery(){
  if(draining||!failoverEnabled())return;
  draining=true;
  try{
    const {getPool}=await import('./database.ts');
    const report=await drainWriteQueue(getPool(),getMirrorPool());
    if(report.applied||report.stopped)console.warn('failover_drain',JSON.stringify(report));
  }catch(error){console.error('failover_drain_failed',error);}
  finally{draining=false;}
}
export function notePrimaryFailure(error:unknown){
  breaker.failures+=1;
  breaker.lastError=error instanceof Error?error.message:String(error??'').slice(0,300);
  if(breaker.state!=='down')breaker.downSince=Date.now();
  breaker.state='down';
  // 15s, 30s, 60s, then a minute: a database that is restarting is retried quickly, one
  // that is gone for a while stops being hammered by every request.
  const backoff=Math.min(cooldownMs()*Math.pow(2,Math.max(0,breaker.failures-1)),60000);
  breaker.retryAt=Date.now()+backoff;
}
/** Test seam: forget the breaker and any cached pools. */
export function resetFailoverState(){breaker.state='up';breaker.downSince=0;breaker.failures=0;breaker.retryAt=0;breaker.lastError='';mirrorPool=undefined;}

let mirrorPool:Pool|undefined;
export function getMirrorPool(){
  if(!mirrorUrl())throw new Error('GYMOS_FAILOVER_MIRROR_URL is required for the mirror path');
  if(!mirrorPool){
    const {url,ssl}=databaseSecurityConfig(mirrorUrl());
    mirrorPool=new Pool({connectionString:url.href,ssl,max:4,idleTimeoutMillis:30000,connectionTimeoutMillis:8000,keepAlive:true,statement_timeout:30000,query_timeout:45000});
    mirrorPool.on('error',err=>console.error('Mirror connection lost',err));
  }
  return mirrorPool;
}

/** Postgres refuses a write in a read-only transaction with this SQLSTATE. */
export const READ_ONLY_SQLSTATE='25006';
export class FailoverReadOnly extends Error{
  readonly code='failoverReadOnly';
  constructor(cause?:unknown){super('primary database unavailable; this write cannot run against the mirror',{cause});}
}

/**
 * Reads during an outage. Same shape as withScope in database.ts: the callback gets a
 * client inside a transaction with the tenant set, so RLS behaves exactly as on the primary.
 */
export async function withMirrorRead<T>(owner:string,work:(client:Queryable)=>Promise<T>,mirror:PoolLike=getMirrorPool()):Promise<T>{
  const client=await mirror.connect();
  try{
    await client.query('BEGIN');
    await client.query('SET TRANSACTION READ ONLY');
    await client.query("SELECT set_config('app.gym_owner',$1,true)",[owner]);
    const result=await work(client);
    await client.query('COMMIT');
    return result;
  }catch(error){
    try{await client.query('ROLLBACK');}catch{}
    if(isReadOnlyViolation(error))throw new FailoverReadOnly(error);
    throw error;
  }finally{client.release();}
}

export function isReadOnlyViolation(error:unknown){
  const code=(error as {code?:unknown}|null)?.code;
  return code===READ_ONLY_SQLSTATE||(error instanceof Error&&/read-only transaction|cannot execute .* in a read-only/i.test(error.message));
}

const WRITE_KEYWORD=/\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|ALTER|CREATE|DROP|GRANT|REVOKE|COMMENT|REFRESH|CALL|DO|VACUUM|ANALYZE|REINDEX|CLUSTER|SET|LOCK|COPY)\b/i;
/** True when a statement only reads. Used to explain a refused write and to keep the queue honest. */
export function isReadStatement(sql:string){
  const body=sql.replace(/^\s*(--[^\n]*\n|\/\*[\s\S]*?\*\/|\s)+/,'').trim();
  const first=(body.match(/^[A-Za-z]+/)??[''])[0].toUpperCase();
  if(first==='SELECT'||first==='SHOW'||first==='EXPLAIN'||first==='VALUES'||first==='TABLE')return true;
  if(first==='WITH')return !WRITE_KEYWORD.test(body);
  return false;
}

export type QueuedUnit={id:string;owner:string;unit:string;statements:Statement[];createdAt?:string};
export type EnqueueResult={id:string;queued:true};

/**
 * Store a replayable unit of writes in the mirror's queue. The unit is a whole transaction:
 * the statements run in this order, in one transaction, when the primary returns.
 *
 * The caller is responsible for making the statements safe to run later: they must not
 * depend on a value read before the outage, and they must carry their own ids so a retry
 * cannot create a second row (the queue's ledger covers the replay itself, not the meaning
 * of the write).
 */
export async function enqueueWrite(owner:string,unit:string,statements:Statement[],mirror:PoolLike=getMirrorPool()):Promise<EnqueueResult>{
  if(!owner)throw new Error('enqueueWrite requires an owner');
  if(!unit)throw new Error('enqueueWrite requires a unit name');
  if(!statements.length)throw new Error('enqueueWrite requires at least one statement');
  const bytes=new TextEncoder().encode(JSON.stringify(statements)).byteLength;
  if(bytes>maxUnitBytes())throw new Error('failover unit exceeds the queue size limit');
  const id=crypto.randomUUID();
  const client=await mirror.connect();
  try{
    await client.query('INSERT INTO gymos.failover_write_queue(id,owner_id,unit,statements) VALUES($1,$2,$3,$4::jsonb)',[id,owner,unit,JSON.stringify(statements)]);
  }finally{client.release();}
  return {id,queued:true};
}


let freshness:{at:number;notice:MirrorNotice}|undefined;
/**
 * How old the copy is, for the sentence the club reads while the primary is unreachable.
 *
 * The honest answer is the mirror's last successful pull, read from `gymos_sync.status`. When
 * that query cannot run - no grant, a timeout, the view renamed - the answer degrades to a
 * stated bound instead of a guess, because a stamp with an invented time in it is worse than a
 * stamp that admits what it does not know. Cached for a minute: the pull runs every two hours,
 * and one query per request would cost more than it tells anyone.
 */
export async function mirrorNotice():Promise<MirrorNotice|undefined>{
  if(!failoverEnabled())return undefined;
  if(breaker.state!=='down'&&!primaryDown())return undefined;
  const bound=Number(process.env.GYMOS_FAILOVER_MAX_AGE_MINUTES??120);
  const boundMinutes=Number.isFinite(bound)&&bound>0?bound:120;
  if(freshness&&Date.now()-freshness.at<60000)return freshness.notice;
  let notice:MirrorNotice={asOf:null,boundMinutes};
  try{
    const client=await getMirrorPool().connect();
    try{
      const row=(await client.query('SELECT last_pull_at FROM gymos_sync.status LIMIT 1')).rows[0] as {last_pull_at:string|Date}|undefined;
      const asOf=row?.last_pull_at instanceof Date?row.last_pull_at.toISOString():row?.last_pull_at;
      if(asOf)notice={asOf:String(asOf),boundMinutes};
    }finally{client.release();}
  }catch{/* the bound is the answer when the copy cannot say when it was refreshed */}
  freshness={at:Date.now(),notice};
  return notice;
}

export type DrainReport={applied:number;skipped:number;pending:number;stopped?:{id:string;unit:string;error:string}};

/**
 * Apply queued units to the primary, oldest first, each in its own transaction.
 *
 * Exactly once: every unit claims its id in gymos.failover_applied inside the same
 * transaction that applies it. A crash after COMMIT but before the queue row is marked
 * applied therefore replays nothing on the next pass - the claim is already there and the
 * unit is simply marked applied.
 *
 * Order is preserved: the first unit that fails stops the drain, so a later unit can never
 * overtake an earlier one that has not landed.
 */
export async function drainWriteQueue(primary:PoolLike,mirror:PoolLike,{limit=50}:{limit?:number}={}):Promise<DrainReport>{
  const report:DrainReport={applied:0,skipped:0,pending:0};
  const lock=await mirror.connect();
  try{
    const held=await lock.query("SELECT pg_try_advisory_lock(724396174) AS ok");
    if(!held.rows[0]||(held.rows[0] as {ok:boolean}).ok!==true){report.pending=-1;return report;}
    try{
      const rows=(await lock.query("SELECT id,owner_id,unit,statements,attempts FROM gymos.failover_write_queue WHERE state='pending' ORDER BY seq LIMIT $1",[limit])).rows as {id:string;owner_id:string;unit:string;statements:Statement[];attempts:number}[];
      for(const row of rows){
        const client=await primary.connect();
        try{
          await client.query('BEGIN');
          const claim=await client.query('INSERT INTO gymos.failover_applied(unit_id,owner_id) VALUES($1,$2) ON CONFLICT (unit_id) DO NOTHING RETURNING unit_id',[row.id,row.owner_id]);
          if(!claim.rows?.length){
            await client.query('COMMIT');
            await markApplied(lock,row.id);
            report.skipped+=1;
            continue;
          }
          await client.query("SELECT set_config('app.gym_owner',$1,true)",[row.owner_id]);
          for(const statement of row.statements)await client.query(statement.sql,statement.values??[]);
          await client.query('COMMIT');
        }catch(error){
          try{await client.query('ROLLBACK');}catch{}
          const message=error instanceof Error?error.message:String(error).slice(0,500);
          await lock.query("UPDATE gymos.failover_write_queue SET attempts=attempts+1,last_error=$2 WHERE id=$1",[row.id,message]);
          report.stopped={id:row.id,unit:row.unit,error:message};
          report.pending=1;
          return report;
        }finally{client.release();}
        await markApplied(lock,row.id);
        report.applied+=1;
      }
      const left=await lock.query("SELECT count(*)::int AS n FROM gymos.failover_write_queue WHERE state='pending'");
      report.pending=Number((left.rows[0] as {n:number}|undefined)?.n??0);
      return report;
    }finally{await lock.query('SELECT pg_advisory_unlock(724396174)').catch(()=>{});}
  }finally{lock.release();}
}

/**
 * Mark a unit applied in the queue. The unit is already committed on the primary at this
 * point, so a failed bookkeeping update must not fail the drain: the claim in
 * gymos.failover_applied is what prevents a second application, and the next pass finds
 * the claim and only marks the row.
 */
async function markApplied(mirror:Queryable,id:string){
  try{await mirror.query("UPDATE gymos.failover_write_queue SET state='applied',applied_at=now(),attempts=attempts+1 WHERE id=$1 AND state='pending'",[id]);}
  catch(error){console.error('failover_queue_mark_failed',error);}
}

/** Queue depth, for the health and status routes. Never throws: an unreachable mirror reports -1. */
export async function failoverStatus():Promise<{enabled:boolean;mode:'primary'|'read-only';downSince:string|null;failures:number;lastError:string;pending:number}>{
  const base={enabled:failoverEnabled(),mode:(breaker.state==='down'?'read-only':'primary') as 'primary'|'read-only',downSince:breaker.downSince?new Date(breaker.downSince).toISOString():null,failures:breaker.failures,lastError:breaker.lastError,pending:0};
  if(!failoverEnabled())return base;
  try{
    const client=await getMirrorPool().connect();
    try{
      const row=(await client.query("SELECT count(*)::int AS n FROM gymos.failover_write_queue WHERE state='pending'")).rows[0] as {n:number}|undefined;
      return {...base,pending:Number(row?.n??0)};
    }finally{client.release();}
  }catch{return {...base,pending:-1};}
}
