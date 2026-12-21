import {Pool,type PoolClient} from 'pg';
import {meterRows} from './db-egress.ts';
import {recordAcquisition,scheduleAcquisitionFlush,statsRoute} from './db-acquisition-stats.ts';
import {rootCertificates} from 'node:tls';
import {SUPABASE_CA_CHAIN} from '../../certs/supabase-ca-chain.ts';
let pool:Pool|undefined;
const mockClient = {
  query: async () => ({ rows: [], rowCount: 0 }),
  release: () => {},
};
const mockPool = {
  query: async () => ({ rows: [], rowCount: 0 }),
  connect: async () => mockClient,
  on: () => {},
} as unknown as Pool;

// A missing database must never look like a successful empty workspace.
// Mocks are available only to explicit test runs or a deliberate local opt-in.
// The mock pool is a test convenience only; it must never be reachable from a
// production process, even if GYMOS_ALLOW_DB_MOCK leaks into a production env.
const mockAllowed=()=>process.env.NODE_ENV!=='production'&&(process.env.NODE_ENV==='test'||process.env.GYMOS_ALLOW_DB_MOCK==='1');
/**
 * Loopback and RFC1918 addresses. A self-hosted database on the same box reaches the app over
 * the docker bridge (172.17.0.0/16) or over loopback, so the allowance has to cover those and
 * nothing wider: a public address never qualifies, whatever the flag says.
 */
export function isLoopbackOrPrivateHost(host:string){
 const h=host.trim().toLowerCase().replace(/^\[|\]$/g,'');
 if(h==='localhost'||h==='::1')return true;
 const m=/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
 if(!m)return false;
 const parts=[Number(m[1]),Number(m[2]),Number(m[3]),Number(m[4])];
 if(parts.some(part=>part>255))return false;
 const [a,b]=parts;
 return a===127||a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168);
}
export function databaseSecurityConfig(rawUrl:string,nodeEnv=process.env.NODE_ENV){
  const url=new URL(rawUrl);
  const isLocal=isLoopbackOrPrivateHost(url.hostname);
  if(isLocal&&nodeEnv==='production'&&process.env.GYMOS_ALLOW_LOCAL_DB!=='1')throw new Error('Production must use a managed TLS database, not a loopback or private address');
  // pg re-parses the connection string AFTER merging our config object, so any
  // ssl-related query parameter (sslmode/ssl/sslrootcert/...) replaces the hardened
  // ssl object below with a bare `{}` — system root CAs only. The database certificate
  // is issued by a private CA (Supabase Root), so verification then always fails and
  // every request returns 503. Strip those parameters so our TLS settings always win.
  for(const param of ['sslmode','ssl','sslrootcert','sslcert','sslkey','sslnegotiation'])url.searchParams.delete(param);
  // System roots everywhere; the Supabase private root is added only for
  // Supabase-managed hosts (the pooler's certificate chains to it). The PEM
  // is an imported module so the serverless bundle always includes it - a
  // cwd-relative file read is not guaranteed to be packaged.
  const isSupabase=/\.supabase\.(co|com)$/.test(url.hostname.toLowerCase());
  const ssl=isLocal?undefined:{rejectUnauthorized:true,ca:isSupabase?[...rootCertificates,SUPABASE_CA_CHAIN]:[...rootCertificates]};
  return {url,ssl};
}
import {egressSummary,withEgress} from './db-egress.ts';
import {meterGlobal,setGlobalMeterPool} from './egress-global.ts';
export function getPool(){
  if(!process.env.DATABASE_URL){
   if(mockAllowed()){console.warn('DATABASE_URL is not set — test mock active');return mockPool;}
   throw new Error('DATABASE_URL is required; silent database mocks are disabled outside tests');
  }
  try{
   if(!pool){
    const {url,ssl}=databaseSecurityConfig(process.env.DATABASE_URL);
    pool=new Pool({connectionString:url.href,ssl,max:5,idleTimeoutMillis:30000,connectionTimeoutMillis:20000,keepAlive:true,keepAliveInitialDelayMillis:10000,statement_timeout:30000,query_timeout:45000});
    pool.on('error',err=>console.error('Database connection lost',err));
    pool.on('connect',client=>client.on('error',err=>console.error('Database client error',err)));
    instrumentAcquisitions(pool);
    instrumentEgressMeter(pool);
    setGlobalMeterPool(pool as unknown as Parameters<typeof setGlobalMeterPool>[0]);
    scheduleAcquisitionFlush(async()=>getPool());
   }
   return pool;
  }catch(err){
   if(mockAllowed()){console.warn('Database pool unavailable — test mock active',err);return mockPool;}
   throw new Error('Database configuration is invalid; refusing to serve empty data',{cause:err});
  }
}
/**
 * Wrap the pool's connect so every acquisition is measured. `pool.query` acquires through
 * `connect`, so this covers it too, and the client's `release` is where the hold time ends.
 * Both of pg's connect signatures (callback and promise) are preserved: a wrapper that returns a
 * promise where the pool expects a callback hangs `pool.query`.
 */
function instrumentAcquisitions(target:Pool){
 const original=target.connect.bind(target) as (...args:unknown[])=>unknown;
 const counters=()=>({total:target.totalCount,idle:target.idleCount,waiting:target.waitingCount});
 // `acquired` is when the client was handed over. Wait is measured to that moment; hold is
 // measured from it, so a saturated pool does not report its queueing time as holding time.
 const record=(started:number,outcome:'ok'|'connect_error',label:string,acquired?:number)=>{try{const now=performance.now(),c=counters();recordAcquisition({caller:'route',route:label,waitMs:(acquired??now)-started,holdMs:acquired===undefined?null:now-acquired,outcome,poolTotal:c.total,poolIdle:c.idle,poolWaiting:c.waiting});}catch{}};
 // eslint-disable-next-line @typescript-eslint/no-explicit-any
 (target as any).connect=function(...args:any[]){
  const started=performance.now();
  // Captured here, where the stack still holds the module that opened the connection: by the
  // time the client is released that frame is long gone.
  const label=statsRoute();
  const callback=typeof args[args.length-1]==='function'?args.pop():undefined;
  if(callback){
   return original(...args,(error:unknown,client:PoolClient,done:(...a:unknown[])=>unknown)=>{
    const acquired=performance.now();
    if(error){record(started,'connect_error',label);return callback(error,client,done);}
    const wrapped=(...a:unknown[])=>{record(started,'ok',label,acquired);return done(...a);};
    return callback(error,client,wrapped);
   });
  }
  const pending=original(...args) as Promise<PoolClient>;
  return pending.then(client=>{
   const acquired=performance.now();
   const release=client.release.bind(client) as (...a:unknown[])=>unknown;
   let done=false;
   // eslint-disable-next-line @typescript-eslint/no-explicit-any
   (client as any).release=(...a:unknown[])=>{if(!done){done=true;record(started,'ok',label,acquired);}return release(...a);};
   return client;
  },(error:unknown)=>{record(started,'connect_error',label);throw error;});
 };
}

export function postgresSQL(query:string){let index=0;const ignore=/^INSERT OR IGNORE /i.test(query);let sql=query.replace(/\bgym_(states|access|invites|recovery)\b/g,'gymos.gym_$1').replace(/^INSERT OR IGNORE /i,'INSERT ').replace(/\?/g,()=>'$'+(++index));if(ignore)sql+=' ON CONFLICT DO NOTHING';return sql;}
// Retry classification for withScope/db.batch: ONLY transient connection
// failures. pg reports SQLSTATE on err.code; a statement_timeout cancel
// (57014) is an intentionally bounded read and must NOT be retried - a retry
// would double the exact cost the bound exists to cap. The same holds for
// every other SQLSTATE. Only connection-level conditions qualify: the
// server-restart 57P0x class, the 0800x connection-exception class, and
// Node-level socket failures (no SQLSTATE at all).
const RETRYABLE_SQLSTATES=new Set(['57P01','57P02','57P03','08000','08001','08003','08004','08006']);
export function isTransientConnectionError(err:unknown):boolean{
  if(!err||typeof err!=='object')return false;
  const code=(err as {code?:unknown}).code;
  if(typeof code==='string'){
    if(RETRYABLE_SQLSTATES.has(code))return true;
    if(/^\d{5}$/.test(code))return false;
    return code==='ECONNRESET'||code==='ETIMEDOUT'||code==='EPIPE'||code==='ECONNREFUSED'||code==='EHOSTUNREACH'||code==='ENETUNREACH';
  }
  const msg=err instanceof Error?err.message:'';
  return msg.includes('Connection terminated')||msg.includes('Connection lost');
}
type Queryable={query(sql:string,values?:unknown[]):Promise<{rows:unknown[]}>};
/** The same client, with every reply counted against the request's egress meter (db-egress.ts). */
function metered<T extends Queryable>(client:T):T{
  return new Proxy(client,{get(target,prop,receiver){
    if(prop==='query')return async(sql:string,values?:unknown[])=>{const result=await target.query(sql,values);meterRows(sql,values,result?.rows);return result;};
    const value=Reflect.get(target,prop,receiver);
    return typeof value==='function'?value.bind(target):value;
  }});
}
export async function withScope<T>(owner:string,work:(client:PoolClient)=>Promise<T>):Promise<T>{
  // Coverage, not precision: three routes used to be metered by hand, and the meter could not
  // see the other forty-odd that read Postgres, which is why a 13 GB month looked like 2 MB.
  // Any scoped read that no caller has measured now measures itself, labelled by the statements
  // it ran (entities:<collection>, states, photos, counters, other), so the next hour names what
  // is being read instead of leaving us to guess. A caller that already opened a meter keeps its
  // own label and is untouched: this never double counts.
  if(egressSummary())return scopeRun(owner,work);
  const meter=await withEgress(()=>scopeRun(owner,work));
  try{const {countEgress}=await import('./egress-counter');countEgress(owner,'route:'+callerRoute(),meter.bytes);}catch{/* a meter that breaks the thing it measures is worse than none */}
  return meter.result;
}
/**
 * Which route moved these bytes, without asking forty-odd handlers to say their own name.
 *
 * A total that is not attributed tells us the size of a problem we already know the size of.
 * The route module is on the stack at the moment the meter starts, so it is read from there:
 * `app/api/workspace/changes/route.ts` becomes `workspace/changes`. A frame we cannot read
 * falls back to `other:unknown` rather than guessing, so an unattributed row is visible as one.
 * One stack capture per metered request, taken only when a meter starts.
 */
/**
 * Count every reply at the pool, not just the ones a route remembered to wrap.
 *
 * `withScope` measures a request that knows its club; this measures the connection itself, so a
 * route that takes a client by hand, a background job, and the mirror's own reads all land in the
 * same table. The label is the route on the stack, or `other:unknown` when nothing identifies
 * itself, so an unattributed row is visible as one instead of hiding inside a total.
 */
const meteredClients=new WeakSet<object>();
function instrumentEgressMeter(pool:Pool){
  const originalQuery=pool.query.bind(pool) as (...a:never[])=>unknown;
  (pool as unknown as {query:(...a:never[])=>unknown}).query=function(...args:never[]){
    const result=originalQuery(...args);
    if(result&&typeof (result as {then?:unknown}).then==='function'){
      (result as Promise<unknown>).then(r=>meterGlobal(callerRoute(),r)).catch(()=>{});
    }
    return result;
  };
  const originalConnect=pool.connect.bind(pool) as (...a:never[])=>unknown;
  (pool as unknown as {connect:(...a:never[])=>unknown}).connect=function(...args:never[]){
    const result=originalConnect(...args);
    if(result&&typeof (result as {then?:unknown}).then==='function'){
      return (result as Promise<unknown>).then(client=>{wrapMeteredClient(client);return client;});
    }
    return result;
  };
}
function wrapMeteredClient(client:unknown){
  const c=client as {query:(...a:never[])=>unknown};
  if(!c||typeof c.query!=='function'||meteredClients.has(c))return;
  meteredClients.add(c);
  const originalQuery=c.query.bind(c) as (...a:never[])=>unknown;
  c.query=function(...args:never[]){
    const result=originalQuery(...args);
    if(result&&typeof (result as {then?:unknown}).then==='function'){
      (result as Promise<unknown>).then(r=>meterGlobal(callerRoute(),r)).catch(()=>{});
    }
    return result;
  };
}

function callerRoute():string{
  try{
    const stack=new Error().stack??'';
    const match=/app\/api\/([A-Za-z0-9_\/-]+)\/route\.(?:ts|tsx|js|mjs)/.exec(stack);
    if(match&&match[1])return match[1];
    const lib=/app\/lib\/([A-Za-z0-9_\/-]+)\.(?:ts|tsx|js|mjs)/.exec(stack);
    if(lib&&lib[1])return 'lib:'+lib[1];
  }catch{}
  return 'other:unknown';
}

async function scopeRun<T>(owner:string,work:(client:PoolClient)=>Promise<T>):Promise<T>{let lastError:unknown;for(let attempt=0;attempt<2;attempt++){try{const client=await getPool().connect();try{await client.query('BEGIN');await client.query("SELECT set_config('app.gym_owner',$1,true)",[owner]);const result=await work(metered(client));await client.query('COMMIT');return result;}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}catch(err){lastError=err;if(attempt===0&&isTransientConnectionError(err)){await new Promise(r=>setTimeout(r,250));continue;}throw err;}}throw lastError;}
class Statement{
  readonly sql:string;readonly values:unknown[];
  constructor(sql:string,values:unknown[]=[]){this.sql=sql;this.values=values;}
  bind(...values:unknown[]){return new Statement(this.sql,values);}
  async execute(client:Pool|PoolClient=getPool()){return client.query(postgresSQL(this.sql),this.values);}
  async first<T>(owner?:string){const result=owner?await withScope(owner,client=>this.execute(client)):await this.execute();return result.rows[0] as T|null??null;}
  async all(owner?:string){const result=owner?await withScope(owner,client=>this.execute(client)):await this.execute();return {results:result.rows};}
  async run(owner?:string){const result=owner?await withScope(owner,client=>this.execute(client)):await this.execute();return {meta:{changes:result.rowCount??0}};}
}
export const db={prepare:(sql:string)=>new Statement(sql),async batch(statements:Statement[],owner?:string){let lastError:unknown;for(let attempt=0;attempt<2;attempt++){try{const client=await getPool().connect();try{await client.query('BEGIN');if(owner)await client.query("SELECT set_config('app.gym_owner',$1,true)",[owner]);await client.query("SELECT pg_advisory_xact_lock(724396173)");const result=[];for(const statement of statements){const row=await statement.execute(client);result.push({meta:{changes:row.rowCount??0},results:row.rows});}await client.query('COMMIT');return result;}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}catch(err){lastError=err;if(attempt===0&&isTransientConnectionError(err)){await new Promise(r=>setTimeout(r,250));continue;}throw err;}}throw lastError;}};
