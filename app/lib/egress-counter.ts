import {withScope} from './database.ts';
import {isFirestorePersistence} from './firestore-db.ts';

/**
 * Which route moves the bytes.
 *
 * The meter in db-egress counts what one request pulled out of Postgres, and the bill is
 * that same pipe summed over a day. This keeps one row a minute per club and route, so the
 * answer comes from the app instead of from guesswork: an additive table, pruned to seven
 * days, written after the response is built, and never allowed to fail a request.
 */
export type EgressRow={owner:string;route:string;bucket:number;requests:number;bytes:number;build:string;trigger:string};

/** Buckets one request into its minute. Pure, so the arithmetic is testable without a database. */
export class EgressAccumulator{
  private rows=new Map<string,EgressRow>();
  add(owner:string,route:string,bytes:number,now=Date.now(),facts:{build?:string;trigger?:string}={}):void{
    if(!owner||!route)return;
    const bucket=Math.floor(now/60000)*60000;
    const build=facts.build||'unknown',trigger=facts.trigger||'unknown';
    const key=owner+'\u0000'+route+'\u0000'+bucket+'\u0000'+build+'\u0000'+trigger;
    const row=this.rows.get(key);
    if(row){row.requests+=1;row.bytes+=Math.max(0,Math.round(bytes));return;}
    // A hard cap keeps a runaway process from growing memory instead of a bill.
    if(this.rows.size>=500)return;
    this.rows.set(key,{owner,route,bucket,requests:1,bytes:Math.max(0,Math.round(bytes)),build,trigger});
  }
  /** Everything older than the current minute, which is the part that will not change again. */
  take(now=Date.now()):EgressRow[]{
    const cutoff=Math.floor(now/60000)*60000;
    const ready:EgressRow[]=[];
    for(const [key,row] of this.rows)if(row.bucket<cutoff){ready.push(row);this.rows.delete(key);}
    return ready;
  }
  get size():number{return this.rows.size;}
}

const accumulator=new EgressAccumulator();
let flushing=false;
let lastPrune=0;

/** Record one served request. Fire and forget: it never throws and never blocks the answer. */
export function countEgress(owner:string,route:string,bytes:number,facts:{build?:string;trigger?:string}={}):void{
  try{accumulator.add(owner,route,bytes,Date.now(),facts);}catch{/* a meter that breaks the thing it measures is worse than none */}
  if(!flushing)void flushEgress();
}

/** Write the minutes that are finished. Never throws. */
export async function flushEgress(now=Date.now()):Promise<void>{
  if(isFirestorePersistence())return;
  const ready=accumulator.take(now);
  if(!ready.length)return;
  flushing=true;
  try{
    const byOwner=new Map<string,EgressRow[]>();
    for(const row of ready){const list=byOwner.get(row.owner)??[];list.push(row);byOwner.set(row.owner,list);}
    for(const [owner,rows] of byOwner){
      await withScope(owner,async c=>{
        for(const row of rows){
          await c.query('INSERT INTO gymos.gym_egress_minute(owner_id,route,bucket,client_build,trigger_kind,requests,bytes) VALUES($1,$2,to_timestamp($3/1000.0),$4,$5,$6,$7) ON CONFLICT(owner_id,route,bucket,client_build,trigger_kind) DO UPDATE SET requests=gymos.gym_egress_minute.requests+excluded.requests,bytes=gymos.gym_egress_minute.bytes+excluded.bytes',[row.owner,row.route,row.bucket,row.build,row.trigger,row.requests,row.bytes]);
        }
        if(now-lastPrune>3600000){
          lastPrune=now;
          await c.query("DELETE FROM gymos.gym_egress_minute WHERE bucket<now()-interval '7 days'");
        }
      });
    }
  }catch{/* the meter must never be the reason a member sees an error */}
  finally{flushing=false;}
}
