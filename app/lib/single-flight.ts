// A double tap or a retried request must not create a second record at a payment gateway or auth provider.
// Calls with the same key share one in-flight run, and a finished successful result is replayed for a short time.
// Held in this server process only: it stops the double click, it is not a cross-server lock.
type Entry<T>={promise:Promise<T>;expires:number};
const entries=new Map<string,Entry<unknown>>();
export async function singleFlight<T>(key:string,ttlMs:number,run:()=>Promise<T>,keep:(value:T)=>boolean=()=>true,now:()=>number=Date.now):Promise<T>{
  const t=now();
  for(const [k,v] of entries)if(v.expires<=t)entries.delete(k);
  const hit=entries.get(key) as Entry<T>|undefined;
  if(hit)return hit.promise;
  const promise=run();
  entries.set(key,{promise,expires:t+ttlMs});
  try{const value=await promise;if(!keep(value))entries.delete(key);return value;}catch(e){entries.delete(key);throw e;}
}
export function singleFlightReset(){entries.clear();}
