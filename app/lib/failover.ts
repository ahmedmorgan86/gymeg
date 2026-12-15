import {Pool} from 'pg';
import {createHash} from 'node:crypto';
import {databaseSecurityConfig} from './db-config.ts';
import type {Envelope} from './workspace-envelope.ts';

/**
 * Failover data path.
 *
 * Production Postgres (Supabase) is the primary. A second free Supabase project holds a copy
 * of it, pulled by pg_cron jobs inside that project (schema gymos_sync). When the primary
 * cannot be reached this layer does two things instead of failing the request:
 *
 *   1. Reads run against the mirror, inside a READ ONLY transaction. A write attempted in
 *      that transaction is refused by Postgres itself (SQLSTATE 25006), so a stale mirror
 *      can never accept a change.
 *   2. Writes that the caller registers as a replayable unit are stored in the mirror's
 *      queue and applied to the primary, in order, when it comes back.
 *
 * The queue and its ledger live in schema gymos_failover, which the standby's sync does not
 * manage: gymos_sync classifies, copies and wipes every ordinary table in schema gymos, and a
 * queue living there would be replaced on every refresh.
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
const maxAttempts=()=>{const n=Number(process.env.GYMOS_FAILOVER_MAX_ATTEMPTS??6);return Number.isFinite(n)&&n>=1?n:6;};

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

const digestOf=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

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
    // The queue's RLS policy is scoped to the club, exactly like the primary's own tables,
    // so the write has to say which club it belongs to.
    await client.query("SELECT set_config('app.gym_owner',$1,false)",[owner]);
    await client.query('INSERT INTO gymos_failover.write_queue(id,owner_id,unit,statements) VALUES($1,$2,$3,$4::jsonb)',[id,owner,unit,JSON.stringify(statements)]);
  }finally{client.release();}
  return {id,queued:true};
}

/**
 * Queue a club write as an operation envelope rather than as SQL statements.
 *
 * The state document is versioned, so the unit has to be the operation: replaying it against
 * whatever the state is when the primary returns is correct, while replaying a captured
 * document would conflict or overwrite what happened in between. The envelope carries its own
 * timestamp, so a check-in kept during an outage lands with the time it happened, and its
 * receipt and digest, so a repeated request is recognised instead of applied twice.
 */
export async function enqueueOperation(env:Envelope,mirror:PoolLike=getMirrorPool()):Promise<EnqueueResult>{
 if(!env.owner)throw new Error('enqueueOperation requires an owner');
 if(!env.requestId)throw new Error('enqueueOperation requires a requestId');
 if(!env.operation?.type)throw new Error('enqueueOperation requires an operation');
 if(!env.actorId)throw new Error('enqueueOperation requires an actorId');
 if(!env.at)throw new Error('enqueueOperation requires the request clock');
 const bytes=new TextEncoder().encode(JSON.stringify(env)).byteLength;
 if(bytes>maxUnitBytes())throw new Error('failover unit exceeds the queue size limit');
 const {envelopeReceipt,envelopeDigest}=await import('./workspace-envelope.ts');
 const id=crypto.randomUUID();
 const client=await mirror.connect();
 try{
  await client.query("SELECT set_config('app.gym_owner',$1,false)",[env.owner]);
  await client.query("INSERT INTO gymos_failover.write_queue(id,owner_id,unit,kind,statements,operation,request_id,receipt_id,digest,actor_id,requested_at) VALUES($1,$2,$3,'operation','[]'::jsonb,$4::jsonb,$5,$6,$7,$8,$9)",
   [id,env.owner,'workspace.operation',JSON.stringify(env),env.requestId,envelopeReceipt(env),envelopeDigest(env),env.actorId,env.at]);
 }finally{client.release();}
 return {id,queued:true};
}

export type DeviceEnvelope={owner:string;branch:string;device:string;at:string;input:unknown};
/** Queue a device punch. It is replayed through the same ingest the webhook uses, which ignores a duplicate. */
export async function enqueueDevice(env:DeviceEnvelope,mirror:PoolLike=getMirrorPool()):Promise<EnqueueResult>{
 const bytes=new TextEncoder().encode(JSON.stringify(env)).byteSize??new TextEncoder().encode(JSON.stringify(env)).byteLength;
 if(bytes>maxUnitBytes())throw new Error('failover unit exceeds the queue size limit');
 const id=crypto.randomUUID();
 const client=await mirror.connect();
 try{
  await client.query("SELECT set_config('app.gym_owner',$1,false)",[env.owner]);
  await client.query("INSERT INTO gymos_failover.write_queue(id,owner_id,unit,kind,statements,operation) VALUES($1,$2,$3,'device','[]'::jsonb,$4::jsonb)",[id,env.owner,'device.punch',JSON.stringify(env)]);
 }finally{client.release();}
 return {id,queued:true};
}
export type DeviceReplayer=(client:ClientLike,row:{id:string;owner_id:string;operation:DeviceEnvelope})=>Promise<'applied'|'skipped'>;
let deviceReplayer:DeviceReplayer|undefined;
export function setDeviceReplayer(fn:DeviceReplayer|undefined){deviceReplayer=fn;}
async function defaultDeviceReplayer(client:ClientLike,row:{id:string;owner_id:string;operation:DeviceEnvelope}){
 const {replayDevice}=await import('./workspace-replay.ts');
 return replayDevice(client,row);
}

export type QueuedOperationRow={id:string;owner_id:string;operation:Envelope};
export type OperationReplayer=(client:ClientLike,row:QueuedOperationRow)=>Promise<'applied'|'skipped'>;
let operationReplayer:OperationReplayer|undefined;
/** Test seam: the drain normally replays through the app's own state path. */
export function setOperationReplayer(fn:OperationReplayer|undefined){operationReplayer=fn;}
async function defaultReplayer(client:ClientLike,row:QueuedOperationRow){
 const {replayEnvelope}=await import('./workspace-replay.ts');
 return replayEnvelope(client,row);
}

export type DrainReport={applied:number;skipped:number;failed:number;pending:number;stopped?:{id:string;unit:string;error:string}};

type QueueRow={id:string;owner_id:string;unit:string;kind:string;statements:Statement[]|null;operation:Envelope|DeviceEnvelope|null;attempts:number;receipt_id:string|null;digest:string|null;requested_at:string|null};

/**
 * Apply queued units to the primary, oldest first, each in its own transaction.
 *
 * Exactly once: every unit records its receipt in gymos_failover.applied inside the same
 * transaction that applies it. A crash after COMMIT but before the queue row is marked applied
 * therefore replays nothing on the next pass - the receipt is already there and the unit is
 * simply marked applied. A receipt that is already present with a different digest is a hard
 * failure, not a retry: the same request id carrying different content means two different
 * writes are competing for one receipt.
 *
 * Order is preserved: the first unit that fails stops the drain, so a later unit can never
 * overtake an earlier one that has not landed. A unit that has exhausted its attempts, or whose
 * receipt contradicts it, is marked failed and no longer blocks the queue.
 */
export async function drainWriteQueue(primary:PoolLike,mirror:PoolLike,{limit=50}:{limit?:number}={}):Promise<DrainReport>{
  const report:DrainReport={applied:0,skipped:0,failed:0,pending:0};
  const lock=await mirror.connect();
  try{
    const held=await lock.query("SELECT pg_try_advisory_lock(724396174) AS ok");
    if(!held.rows[0]||(held.rows[0] as {ok:boolean}).ok!==true){report.pending=-1;return report;}
    try{
      // The drain is the one reader that sees units of every club, so it declares itself. The
      // queue's RLS policies allow that only inside this transaction.
      await lock.query("SELECT set_config('app.failover_drain','1',false)");
      const rows=(await lock.query("SELECT id,owner_id,unit,kind,statements,operation,attempts,receipt_id,digest,requested_at FROM gymos_failover.write_queue WHERE state='pending' AND next_attempt_at<=now() ORDER BY seq LIMIT $1",[limit])).rows as QueueRow[];
      for(const row of rows){
        const receipt=row.receipt_id??('unit:'+row.id);
        const digest=row.digest??digestOf(row.kind==='sql'?row.statements:row.operation);
        const client=await primary.connect();
        let contradiction='';
        try{
          await client.query('BEGIN');
          await client.query("SELECT set_config('app.failover_drain','1',true), set_config('app.gym_owner',$1,true)",[row.owner_id]);
          const claim=await client.query('INSERT INTO gymos_failover.applied(receipt_id,unit_id,owner_id,digest) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING receipt_id',[receipt,row.id,row.owner_id,digest]);
          if(!claim.rows?.length){
            const existing=(await client.query('SELECT receipt_id,unit_id,digest FROM gymos_failover.applied WHERE receipt_id=$1 OR unit_id=$2',[receipt,row.id])).rows[0] as {receipt_id:string;unit_id:string;digest:string}|undefined;
            if(existing&&existing.digest!==digest){
              contradiction='receiptDigestMismatch';
              throw new Error('receiptDigestMismatch');
            }
            await client.query('COMMIT');
            await markApplied(lock,row.id);
            report.skipped+=1;
            continue;
          }
          if(row.kind==='operation'){
            if(!row.operation)throw new Error('operation unit has no envelope');
            await (operationReplayer??defaultReplayer)(client,{id:row.id,owner_id:row.owner_id,operation:row.operation as Envelope});
          }else if(row.kind==='device'){
            if(!row.operation)throw new Error('device unit has no envelope');
            await (deviceReplayer??defaultDeviceReplayer)(client,{id:row.id,owner_id:row.owner_id,operation:row.operation as unknown as DeviceEnvelope});
          }else{
            for(const statement of row.statements??[])await client.query(statement.sql,statement.values??[]);
          }
          await client.query('COMMIT');
        }catch(error){
          try{await client.query('ROLLBACK');}catch{}
          const message=contradiction||(error instanceof Error?error.message:String(error).slice(0,500));
          const attempts=row.attempts+1;
          if(contradiction||attempts>=maxAttempts()){
            // Dead letter: a unit that cannot ever land, or has failed too often, stops being
            // retried so one poisoned unit cannot freeze every club's queue behind it.
            await markFailed(lock,row.id,message,attempts);
            report.failed+=1;
            continue;
          }
          await retryLater(lock,row.id,message,attempts);
          report.stopped={id:row.id,unit:row.unit,error:message};
          report.pending=1;
          return report;
        }finally{client.release();}
        await markApplied(lock,row.id);
        report.applied+=1;
      }
      const left=await lock.query("SELECT count(*)::int AS n FROM gymos_failover.write_queue WHERE state='pending'");
      report.pending=Number((left.rows[0] as {n:number}|undefined)?.n??0);
      return report;
    }finally{await lock.query('SELECT pg_advisory_unlock(724396174)').catch(()=>{});}
  }finally{lock.release();}
}

/**
 * Mark a unit applied in the queue. The unit is already committed on the primary at this
 * point, so a failed bookkeeping update must not fail the drain: the receipt in
 * gymos_failover.applied is what prevents a second application, and the next pass finds
 * the receipt and only marks the row.
 */
async function markApplied(mirror:Queryable,id:string){
  try{await mirror.query("UPDATE gymos_failover.write_queue SET state='applied',applied_at=now(),attempts=attempts+1 WHERE id=$1 AND state IN ('pending','claimed')",[id]);}
  catch(error){console.error('failover_queue_mark_failed',error);}
}
/** A unit that failed but may succeed later: back off, growing with each attempt, and stay pending. */
async function retryLater(mirror:Queryable,id:string,message:string,attempts:number){
  const seconds=Math.min(30*Math.pow(2,Math.max(0,attempts-1)),900);
  try{await mirror.query("UPDATE gymos_failover.write_queue SET state='pending',attempts=$2,last_error=$3,next_attempt_at=now()+($4||' seconds')::interval WHERE id=$1",[id,attempts,message,String(seconds)]);}
  catch(error){console.error('failover_queue_retry_failed',error);}
}
/** A unit that must not be retried: mark it failed and keep the reason. */
async function markFailed(mirror:Queryable,id:string,message:string,attempts:number){
  try{await mirror.query("UPDATE gymos_failover.write_queue SET state='failed',attempts=$2,last_error=$3 WHERE id=$1",[id,attempts,message]);}
  catch(error){console.error('failover_queue_dead_letter_failed',error);}
}

/** Queue depth, for the health and status routes. Never throws: an unreachable mirror reports -1. */
export async function failoverStatus():Promise<{enabled:boolean;mode:'primary'|'read-only';downSince:string|null;failures:number;lastError:string;pending:number}>{
  const base={enabled:failoverEnabled(),mode:(breaker.state==='down'?'read-only':'primary') as 'primary'|'read-only',downSince:breaker.downSince?new Date(breaker.downSince).toISOString():null,failures:breaker.failures,lastError:breaker.lastError,pending:0};
  if(!failoverEnabled())return base;
  try{
    const client=await getMirrorPool().connect();
    try{
      await client.query("SELECT set_config('app.failover_drain','1',false)");
      const row=(await client.query("SELECT count(*)::int AS n FROM gymos_failover.write_queue WHERE state='pending'")).rows[0] as {n:number}|undefined;
      return {...base,pending:Number(row?.n??0)};
    }finally{client.release();}
  }catch{return {...base,pending:-1};}
}
