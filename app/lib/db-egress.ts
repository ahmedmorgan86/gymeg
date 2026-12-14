import {AsyncLocalStorage} from 'node:async_hooks';

/**
 * What one request pulled out of Postgres.
 *
 * The Supabase bill is Shared Pooler Egress: bytes leaving Postgres for our own server.
 * What a phone downloads is Vercel egress and does not touch that bill, so trimming the
 * JSON we hand back proves nothing about the database. This meter counts the other pipe:
 * every driver reply a request receives, measured as the compact JSON of the rows.
 *
 * The figure excludes the protocol overhead of the wire format (a few bytes per field and
 * per row) and is therefore a slight under-count, never an over-count. It is comparable
 * between two requests that read the same shapes, which is what the numbers are for.
 */
export type EgressQuery={label:string;bytes:number;rows:number};
export type EgressMeter={bytes:number;queries:EgressQuery[];keys:Record<string,number>;collections:Record<string,number>};
const store=new AsyncLocalStorage<EgressMeter>();

/** Bytes a driver reply costs, approximated by its compact JSON. */
export function rowBytes(rows:unknown):number{
  if(!Array.isArray(rows)||!rows.length)return 0;
  try{return Buffer.byteLength(JSON.stringify(rows),'utf8');}catch{return 0;}
}

/** Which table a statement reads, and which collection when the statement names one. */
export function statementLabel(sql:string,values:unknown[]=[]):string{
  const text=sql.replace(/\s+/g,' ');
  if(text.includes('gymos.gym_entities')){
    const m=/collection=(?:ANY\()?(?:\$(\d+)|'([a-z_]+)')/.exec(text);
    if(m){
      const raw=m[2]??values[Number(m[1])-1];
      const names=Array.isArray(raw)?raw.map(String):typeof raw==='string'&&raw?[raw]:[];
      if(names.length)return 'entities:'+names.join('+');
    }
    return 'entities';
  }
  if(text.includes('gymos.gym_states'))return 'states';
  if(text.includes('gymos.gym_photos'))return 'photos';
  if(text.includes('gymos.gym_entity_counters'))return 'counters';
  return 'other';
}

/** Count one driver reply against the current request's meter. A no-op outside withEgress. */
export function meterRows(sql:string,values:unknown[]|undefined,rows:unknown){
  const meter=store.getStore();
  if(!meter)return;
  const bytes=rowBytes(rows);
  if(!bytes)return;
  const label=statementLabel(sql,values??[]);
  if(label==='states')meterStateKeys(meter,rows);
  if(label.startsWith('entities'))meterCollectionRows(meter,rows);
  meter.bytes+=bytes;
  const seen=meter.queries.find(q=>q.label===label);
  if(seen){seen.bytes+=bytes;seen.rows+=(rows as unknown[]).length;}
  else meter.queries.push({label,bytes,rows:(rows as unknown[]).length});
}

/**
 * The gym_states payload is one row holding every non-collection key: settings, community
 * messages, competitions. Knowing which key costs what is the difference between trimming
 * an answer and reading less, so a metered request also records the size of each top-level
 * key it pulled. Only metered requests parse the payload; nothing else pays for this.
 */
function meterStateKeys(meter:EgressMeter,rows:unknown){
  for(const row of rows as {payload?:unknown}[]){
    if(typeof row?.payload!=='string')continue;
    let parsed:Record<string,unknown>;
    try{parsed=JSON.parse(row.payload) as Record<string,unknown>;}catch{continue;}
    for(const [key,value] of Object.entries(parsed))meter.keys[key]=(meter.keys[key]??0)+Buffer.byteLength(JSON.stringify(value??null),'utf8');
  }
}

/**
 * The packet asks for every collection of a club in one read, so knowing which collection
 * costs what is what decides the split. Only metered requests pay for this.
 */
function meterCollectionRows(meter:EgressMeter,rows:unknown){
  for(const row of rows as {collection?:unknown;payload?:unknown}[]){
    const collection=typeof row?.collection==='string'?row.collection:'';
    if(!collection)continue;
    meter.collections[collection]=(meter.collections[collection]??0)+Buffer.byteLength(JSON.stringify(row.payload??null),'utf8');
  }
}

/** Run a request with a meter attached. Every database reply inside it is counted. */
export async function withEgress<T>(work:()=>Promise<T>):Promise<{result:T;bytes:number;queries:EgressQuery[];keys:Record<string,number>;collections:Record<string,number>}>{
  const meter:EgressMeter={bytes:0,queries:[],keys:{},collections:{}};
  return store.run(meter,async()=>{
    const result=await work();
    return{result,bytes:meter.bytes,queries:meter.queries,keys:meter.keys,collections:meter.collections};
  });
}

/** The running request's totals, or null outside withEgress. */
export function egressSummary(){const meter=store.getStore();return meter?{bytes:meter.bytes,queries:meter.queries,keys:meter.keys,collections:meter.collections}:null;}

/** `x-db-queries` value: biggest first, so a response names the read that costs the most. */
export function egressHeader(queries:EgressQuery[]):string{
  return [...queries].sort((a,b)=>b.bytes-a.bytes).slice(0,8).map(q=>`${q.label}=${q.bytes}`).join(' ');
}

/** `x-db-keys` value: the biggest keys of the gym_states payload, biggest first. */
export function egressKeysHeader(keys:Record<string,number>):string{
  return Object.entries(keys).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([k,v])=>`${k}=${v}`).join(' ');
}

/** `x-db-collections` value: the collections the packet pulled, biggest first. */
export function egressCollectionsHeader(collections:Record<string,number>):string{
  return Object.entries(collections).sort((a,b)=>b[1]-a[1]).slice(0,16).map(([k,v])=>`${k}=${v}`).join(' ');
}
