import {getPool,withScope} from './database.ts';
import {isFirestorePersistence} from './firestore-db.ts';

// Retention windows, stated here so the club can be told the number and the code
// cannot drift from what it promises. A row leaves the hot table only when it is
// older than its window, and it lands in the matching archive table in the same
// transaction: nothing is deleted, and restore puts it back.
export const RETENTION_DAYS={workspaceEvents:180,whatsappMessages:365,visits:730,invoices:1095} as const;
export type RetentionTable='workspaceEvents'|'whatsappMessages'|'visits'|'invoices';

type Plan={hot:string;archive:string;dateColumn:string;select:string;insert:string;days:number;guard?:string};
// A guard keeps a row live even when it is old enough to move: age alone is not
// proof that the row can no longer change a balance, a quota or a gate decision.
// $3 is the club's today, so "still running" means running now, not when the row
// was written. Both the count the club is shown and the move itself use it, so
// the number on screen is the number that will move.
const TODAY_PARAM='$3::text';
const PLANS:Record<RetentionTable,Plan>={
 workspaceEvents:{
  hot:'gymos.workspace_events',archive:'gymos.workspace_events_archive',dateColumn:'created_at',days:RETENTION_DAYS.workspaceEvents,
  select:'id,owner_id,tenant_id,revision,event_type,collection,entity_id,branch,operation,payload,actor,created_at',
  insert:'id,owner_id,tenant_id,revision,event_type,collection,entity_id,branch,operation,payload,actor,created_at',
 },
 whatsappMessages:{
  hot:'gymos.whatsapp_messages',archive:'gymos.whatsapp_messages_archive',dateColumn:'created_at',days:RETENTION_DAYS.whatsappMessages,
  select:'owner_id,id,inbox_id,branch,direction,provider,provider_message_id,body,media_type,media_url,status,error_code,created_at',
  insert:'owner_id,id,inbox_id,branch,direction,provider,provider_message_id,body,media_type,media_url,status,error_code,created_at',
 },
 visits:{
  hot:'gymos.gym_entities',archive:'gymos.gym_entities_archive',dateColumn:"COALESCE(payload->>'day',payload->>'at')",days:RETENTION_DAYS.visits,
  // A visit inside a membership period that is still running can still count
  // against that period's quota, so it stays live until the period ends.
  guard:`AND NOT EXISTS (SELECT 1 FROM gymos.gym_entities m WHERE m.owner_id=$1 AND m.collection='members' AND m.payload->>'id'=gymos.gym_entities.payload->>'member' AND EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(m.payload->'membershipPeriods','[]'::jsonb)) per WHERE per->>'start'<=gymos.gym_entities.payload->>'day' AND per->>'end'>=gymos.gym_entities.payload->>'day' AND per->>'end'>=${TODAY_PARAM}))`,
  select:'owner_id,collection,entity_id,position,branch,payload',insert:'owner_id,collection,entity_id,position,branch,payload',
 },
 invoices:{
  hot:'gymos.gym_entities',archive:'gymos.gym_entities_archive',dateColumn:"COALESCE(payload->>'due',payload->>'day')",days:RETENTION_DAYS.invoices,
  // An invoice with money still owed, or the charge behind a class that can still
  // be cancelled, stays live: both can still change a balance.
  guard:`AND (COALESCE((gymos.gym_entities.payload->>'voided')::boolean,false) OR COALESCE((gymos.gym_entities.payload->>'total')::numeric,0)-COALESCE((SELECT SUM((a->>'minor')::numeric) FROM jsonb_array_elements(COALESCE(gymos.gym_entities.payload->'allocations','[]'::jsonb)) a WHERE EXISTS (SELECT 1 FROM gymos.gym_entities pay WHERE pay.owner_id=$1 AND pay.collection='payments' AND pay.payload->>'id'=a->>'payment' AND NOT COALESCE((pay.payload->>'voided')::boolean,false))),0)<=0) AND NOT EXISTS (SELECT 1 FROM gymos.gym_entities c WHERE c.owner_id=$1 AND c.collection='classes' AND EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(c.payload->'charges','[]'::jsonb)) ch WHERE ch->>'invoice'=gymos.gym_entities.payload->>'id'))`,
  select:'owner_id,collection,entity_id,position,branch,payload',insert:'owner_id,collection,entity_id,position,branch,payload',
 },
};

/** What each table holds now: rows, and the rows old enough to move. */
export async function retentionSnapshot(owner:string,now=new Date()){
 if(isFirestorePersistence())throw new Error('archiveUnavailable');
 return withScope(owner,async c=>{
  const out:Record<string,unknown>={};
  for(const [name,plan] of Object.entries(PLANS) as [RetentionTable,Plan][]){
   const scope=plan.hot.endsWith('gym_entities')?`AND collection='${name}'`:'';
   const hot=(await c.query(`SELECT count(*)::int n,COALESCE(SUM(pg_column_size(${plan.select.split(',')[0]})),0)::bigint b FROM ${plan.hot} WHERE owner_id=$1 ${scope}`,[owner])).rows[0];
   const due=(await c.query(`SELECT count(*)::int n FROM ${plan.hot} WHERE ${scopeWhere(plan,scope)}`,scopeParams(plan,owner,cutoff(plan.days,now),now))).rows[0];
   const archived=(await c.query(`SELECT count(*)::int n FROM ${plan.archive} WHERE owner_id=$1`, [owner])).rows[0];
   out[name]={hot:hot.n,due:due.n,archived:archived.n,retentionDays:plan.days};
  }
  return out;
 });
}

/**
 * Move every row older than the table's window into its archive, in one transaction.
 * Returns the row count moved and the hot-table count before and after, which is what
 * a club is shown. Reversible with restoreRows.
 */
export async function archiveOldRows(owner:string,table:RetentionTable,now=new Date()){
 if(isFirestorePersistence())throw new Error('archiveUnavailable');
 const plan=PLANS[table];
 const scope=plan.hot.endsWith('gym_entities')?`AND collection='${table}'`:'';
 const before=cutoff(plan.days,now);
 const client=await getPool().connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.gym_owner',$1,true)",[owner]);
  const hotBefore=(await client.query(`SELECT count(*)::int n FROM ${plan.hot} WHERE owner_id=$1 ${scope}`,[owner])).rows[0].n;
  const moved=(await client.query(
   `WITH moved AS (
      INSERT INTO ${plan.archive} (${plan.insert})
      SELECT ${plan.select} FROM ${plan.hot}
      WHERE ${scopeWhere(plan,scope)}
      ON CONFLICT DO NOTHING
      RETURNING 1)
    SELECT count(*)::int n FROM moved`,scopeParams(plan,owner,before,now))).rows[0].n;
  if(moved>0)await client.query(`DELETE FROM ${plan.hot} WHERE ${scopeWhere(plan,scope)}`,scopeParams(plan,owner,before,now));
  const hotAfter=(await client.query(`SELECT count(*)::int n FROM ${plan.hot} WHERE owner_id=$1 ${scope}`,[owner])).rows[0].n;
  const archived=(await client.query(`SELECT count(*)::int n FROM ${plan.archive} WHERE owner_id=$1`,[owner])).rows[0].n;
  await client.query('COMMIT');
  return {table,moved,hotBefore,hotAfter,archived,olderThan:before.toISOString(),retentionDays:plan.days};
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

/** Put archived rows back in the hot table. Ids limit it to a specific set. */
export async function restoreRows(owner:string,table:RetentionTable,ids?:string[]){
 if(isFirestorePersistence())throw new Error('archiveUnavailable');
 const plan=PLANS[table];
 const key=plan.hot.endsWith('gym_entities')?'entity_id':'id';
 const client=await getPool().connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.gym_owner',$1,true)",[owner]);
  const filter=ids&&ids.length?`AND ${key} = ANY($2::text[])`:'';
  const params:unknown[]=ids&&ids.length?[owner,ids]:[owner];
  const restored=(await client.query(
   `WITH back AS (
      INSERT INTO ${plan.hot} (${plan.insert})
      SELECT ${plan.insert} FROM ${plan.archive}
      WHERE owner_id=$1 ${filter}
      ON CONFLICT DO NOTHING
      RETURNING 1)
    SELECT count(*)::int n FROM back`,params)).rows[0].n;
  await client.query(`DELETE FROM ${plan.archive} WHERE owner_id=$1 ${filter}`,params);
  await client.query('COMMIT');
  return {table,restored};
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

/** The age cut plus the plan's guard, and the parameters they need. */
function scopeWhere(plan:Plan,scope:string){return `owner_id=$1 ${scope} AND ${plan.dateColumn} < $2::timestamptz${plan.guard?` ${plan.guard}`:''}`;}
function scopeParams(plan:Plan,owner:string,before:Date,now:Date):unknown[]{return plan.guard?[owner,before,dayOf(now)]:[owner,before];}
function dayOf(now:Date){return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
function cutoff(days:number,now:Date){return new Date(now.getTime()-days*86400000);}
export const retentionPlan=(table:RetentionTable)=>PLANS[table];
