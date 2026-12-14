import {Pool,type PoolClient} from 'pg';
import {meterRows} from './db-egress.ts';
import {databaseSecurityConfig} from './db-config.ts';
import {failoverEnabled,notePrimaryFailure,notePrimarySuccess,primaryDown,withMirrorRead} from './failover.ts';
export {databaseSecurityConfig};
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
   }
   return pool;
  }catch(err){
   if(mockAllowed()){console.warn('Database pool unavailable — test mock active',err);return mockPool;}
   throw new Error('Database configuration is invalid; refusing to serve empty data',{cause:err});
  }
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
/** The primary path: unchanged behaviour, with a single retry for a transient socket error. */
async function primaryScope<T>(owner:string,work:(client:PoolClient)=>Promise<T>):Promise<T>{let lastError:unknown;for(let attempt=0;attempt<2;attempt++){try{const client=await getPool().connect();try{await client.query('BEGIN');await client.query("SELECT set_config('app.gym_owner',$1,true)",[owner]);const result=await work(metered(client));await client.query('COMMIT');notePrimarySuccess();return result;}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}catch(err){lastError=err;if(attempt===0&&isTransientConnectionError(err)){await new Promise(r=>setTimeout(r,250));continue;}throw err;}}throw lastError;}
/**
 * A tenant transaction. While the primary is reachable this is exactly the old path.
 *
 * During an outage (GYMOS_FAILOVER=1) it runs the same callback against the mirror inside a
 * READ ONLY transaction: every read keeps working, and a write is refused by Postgres with
 * SQLSTATE 25006, surfaced as FailoverReadOnly so the route can tell the user the change
 * was not saved instead of showing an empty or stale screen as if it had been.
 */
export async function withScope<T>(owner:string,work:(client:PoolClient)=>Promise<T>):Promise<T>{
  if(primaryDown())return withMirrorRead(owner,work as (client:{query(sql:string,values?:unknown[]):Promise<{rows:unknown[];rowCount?:number|null}>})=>Promise<T>) as Promise<T>;
  try{return await primaryScope(owner,work);}
  catch(error){
    if(failoverEnabled()&&isTransientConnectionError(error)){
      notePrimaryFailure(error);
      return withMirrorRead(owner,work as (client:{query(sql:string,values?:unknown[]):Promise<{rows:unknown[];rowCount?:number|null}>})=>Promise<T>) as Promise<T>;
    }
    throw error;
  }
}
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
