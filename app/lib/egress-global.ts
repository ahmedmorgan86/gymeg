import {rowBytes} from './db-egress.ts';

/**
 * Every driver reply that leaves Postgres, whoever asked for it.
 *
 * `gym_egress_minute` is keyed by owner, so it can only count a read that knows its club, and it
 * only wraps `withScope`. On 15 December the Supabase bar moved 287 MB in 80 minutes while that
 * meter recorded 22 MB an hour: about nine tenths of the bill was invisible, which makes the
 * visible number worse than no number, because it gets reported.
 *
 * This counts at the pool, below every route, so a query cannot escape it by taking a connection
 * by hand. It carries no owner, no statement text and no club data: one row per minute per label
 * with a request count and a byte count.
 */
type GlobalRow={bucket:number;route:string;requests:number;bytes:number};
type PoolLike={connect:()=>Promise<{query:(sql:string,values?:unknown[])=>Promise<unknown>;release:()=>void}>};
let poolRef:PoolLike|null=null;

/** The pool is handed in rather than imported: a dynamic import of the pool module from inside a
 * bundled server route resolved to nothing in production, so the flush threw and was swallowed,
 * and the table stayed empty while the meter looked installed. */
export function setGlobalMeterPool(pool:PoolLike){poolRef=pool;}
const pending=new Map<string,GlobalRow>();
let flushing=false;
let timer:ReturnType<typeof setInterval>|null=null;

/** Count one reply. No-op while the meter is writing its own rows, which would otherwise recurse. */
export function meterGlobal(route:string,result:unknown):void{
  if(flushing)return;
  const bytes=rowBytes((result as {rows?:unknown})?.rows);
  if(!bytes)return;
  const bucket=Math.floor(Date.now()/60000)*60000;
  const key=bucket+'|'+route;
  const row=pending.get(key);
  if(row){row.requests+=1;row.bytes+=bytes;}
  else pending.set(key,{bucket,route,requests:1,bytes});
  if(!timer){
    timer=setInterval(()=>void flushGlobal(),60000);
    if(typeof timer==='object'&&timer&&'unref' in timer)timer.unref();
  }
}

/** Write the buffered minute rows. Imported lazily so the pool can import this module. */
export async function flushGlobal():Promise<void>{
  if(flushing||!pending.size)return;
  flushing=true;
  const batch=[...pending.values()];
  pending.clear();
  try{
    const pool=poolRef;
    if(!pool)return;
    const client=await pool.connect();
    try{
      for(const row of batch){
        await client.query(
          `INSERT INTO gymos.egress_global(bucket,route,requests,bytes) VALUES(to_timestamp($1/1000.0),$2,$3,$4)
           ON CONFLICT(bucket,route) DO UPDATE SET requests=gymos.egress_global.requests+excluded.requests, bytes=gymos.egress_global.bytes+excluded.bytes`,
          [row.bucket,row.route,row.requests,row.bytes]
        );
      }
    }finally{client.release();}
  }catch{/* a meter that breaks the thing it measures is worse than none */}
  finally{flushing=false;}
}
