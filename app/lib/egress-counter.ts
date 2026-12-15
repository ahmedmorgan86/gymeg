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
export type EgressRow={owner:string;route:string;bucket:number;requests:number;bytes:number;build:string;trigger:string;labels:Record<string,number>};

/** The few labels worth keeping per row: enough to name what dominates, bounded so a row stays small. */
export const LABEL_LIMIT=6;
export function topLabels(queries:{label:string;bytes:number}[]|undefined):Record<string,number>{
  const totals:Record<string,number>={};
  for(const query of queries??[]){if(!query||typeof query.label!=='string'||!query.label)continue;totals[query.label]=(totals[query.label]??0)+Math.max(0,Math.round(query.bytes||0));}
  return Object.fromEntries(Object.entries(totals).sort((a,b)=>b[1]-a[1]).slice(0,LABEL_LIMIT));
}

/** Buckets one request into its minute. Pure, so the arithmetic is testable without a database. */
export class EgressAccumulator{
  private rows=new Map<string,EgressRow>();
  add(owner:string,route:string,bytes:number,now=Date.now(),facts:{build?:string;trigger?:string}={},labels:Record<string,number>={}):void{
    if(!owner||!route)return;
    const bucket=Math.floor(now/60000)*60000;
    const build=facts.build||'unknown',trigger=facts.trigger||'unknown';
    const key=owner+'\u0000'+route+'\u0000'+bucket+'\u0000'+build+'\u0000'+trigger;
    const row=this.rows.get(key);
    if(row){row.requests+=1;row.bytes+=Math.max(0,Math.round(bytes));for(const [label,value] of Object.entries(labels))row.labels[label]=(row.labels[label]??0)+Math.max(0,Math.round(value));return;}
    // A hard cap keeps a runaway process from growing memory instead of a bill.
    if(this.rows.size>=500)return;
    this.rows.set(key,{owner,route,bucket,requests:1,bytes:Math.max(0,Math.round(bytes)),build,trigger,labels:{...labels}});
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
export function countEgress(owner:string,route:string,bytes:number,facts:{build?:string;trigger?:string}={},labels:Record<string,number>={}):void{
  try{accumulator.add(owner,route,bytes,Date.now(),facts,labels);}catch{/* a meter that breaks the thing it measures is worse than none */}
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
          await c.query(`INSERT INTO gymos.gym_egress_minute(owner_id,route,bucket,client_build,trigger_kind,requests,bytes,labels) VALUES($1,$2,to_timestamp($3/1000.0),$4,$5,$6,$7,$8::jsonb) ON CONFLICT(owner_id,route,bucket,client_build,trigger_kind) DO UPDATE SET requests=gymos.gym_egress_minute.requests+excluded.requests,bytes=gymos.gym_egress_minute.bytes+excluded.bytes,labels=(SELECT COALESCE(jsonb_object_agg(key,total),'{}'::jsonb) FROM (SELECT key,sum(value) AS total FROM (SELECT key,value FROM jsonb_each_text(gymos.gym_egress_minute.labels) UNION ALL SELECT key,value FROM jsonb_each_text(excluded.labels)) merged GROUP BY key) summed)`,[row.owner,row.route,row.bucket,row.build,row.trigger,row.requests,row.bytes,JSON.stringify(row.labels)]);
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
