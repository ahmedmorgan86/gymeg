import {platformOwnerClub} from './platform-owner-access.ts';
import {isRealDay} from './real-day.ts';
import {readClubPage,readOrderPage,readCommercialAuditPage} from './commercial-lists.ts';
import {appendPlatformClubs} from './platform-directory.ts';
import {resolveSupport} from './platform-support.ts';
import {ownerComplimentary,OWNER_FREE_LIMITS,OWNER_FREE_PLAN} from './platform-owner-license.ts';
import 'server-only';
import type {CommercialClub,CommercialDirectory,Order} from './commercial-types.ts';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {getPool} from './database.ts';
import {isClubDayNotAfterToday} from './club-day.ts';
import {CommercialError,graceUntilFor,licenseGrant,limits,priceMinor,type License} from './licensing.ts';
import {quoteSubscription} from './plan-quote.ts';
import {activationKind,listedOrderAmount,type SubscriptionEvent} from './subscription-events.ts';
import {planFeatureSet,mergePlanFeatures,PLAN_FEATURES} from './plan-features.ts';
import type {ChatGPTUser} from '../chatgpt-auth';
import {emptyState} from './domain.ts';
import {isFirestorePersistence} from './firestore-db.ts';
import {firebaseAction,firebaseClub,firebaseDirectory} from './firestore-commercial.ts';
export const commercialEnabled=()=>process.env.GYMOS_COMMERCIAL==='1';
export function normalizeLicense(row:License):License{for(const field of ['starts_at','ends_at','maintenance_until','grace_until','cancelled_at'] as const){const value=row[field] as unknown;if(value instanceof Date)row[field]=value.toISOString();}return row;}
export type Club={id:string;storage_key:string;name:string;role:'owner'|'manager'|'reception'|'coach';branches:string[]|null};
export async function commercialTransaction<T>(user:ChatGPTUser,work:(client:PoolClient,platform:boolean)=>Promise<T>){
 const client=await getPool().connect();try{await client.query('BEGIN');await client.query("SELECT set_config('app.actor',$1,true)",[user.userId]);
 const platform=(await client.query('SELECT user_id FROM gymos.platform_admins WHERE user_id=$1',[user.userId])).rowCount===1;
 if(platform)await client.query("SELECT set_config('app.platform','1',true)");
 const result=await work(client,platform);await client.query('COMMIT');return result;
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
export async function selectClub(client:PoolClient,actor:string,id?:string,platform=false):Promise<Club|null>{
 const overseen=await platformOwnerClub(client,platform,actor,id);if(overseen)return overseen;
 // Only the actor's membership is visible before selecting a tenant.
 const rows=(await client.query('SELECT tenant_id,role,branches FROM gymos.tenant_memberships WHERE user_id=$1 AND NOT revoked ORDER BY tenant_id',[actor])).rows;
 for(const membership of rows){await client.query("SELECT set_config('app.tenant',$1,true)",[membership.tenant_id]);const row=(await client.query('SELECT id,storage_key,name FROM gymos.tenants WHERE id=$1',[membership.tenant_id])).rows[0];if(row&&(!id||id===row.id||id===row.storage_key))return{...row,role:membership.role,branches:membership.branches};}
 return null;
}
export async function commercialContext(user:ChatGPTUser,id?:string,supportToken?:string){if(isFirestorePersistence())return firebaseClub(user,id);return commercialTransaction(user,async(client,platform)=>{if(supportToken){const result=await resolveSupport(client,platform,user.userId,id,supportToken);result.license=normalizeLicense(result.license);return {...result,platformOwnerAccess:false};}const club=await selectClub(client,user.userId,id,platform);if(!club)throw new CommercialError('chooseClub',409);const licenseRow=(await client.query('SELECT * FROM gymos.tenant_licenses WHERE tenant_id=$1',[club.id])).rows[0] as License|undefined;if(!licenseRow)throw new CommercialError('licenseReadOnly',403);const planRow=(await client.query('SELECT to_jsonb(p) AS plan FROM gymos.commercial_plans p JOIN gymos.tenant_licenses l ON l.plan_id=p.id WHERE l.tenant_id=$1',[club.id])).rows[0] as {plan?:{features?:unknown}}|undefined;const license={...normalizeLicense(licenseRow),features:planRow?.plan?.features??null};return{...club,license,platformOwnerAccess:ownerComplimentary(platform,user.userId),support:undefined};});}
async function audit(client:PoolClient,user:ChatGPTUser,tenant:string|null,action:string,details:unknown={}){await client.query('INSERT INTO gymos.commercial_audit(id,actor,tenant_id,action,details) VALUES($1,$2,$3,$4,$5)',[randomUUID(),user.userId,tenant,action,JSON.stringify(details)]);}
// One lifecycle event per transition, written in the same transaction as the
// transition so the conversion record can never disagree with the licence.
async function subscriptionEvent(client:PoolClient,user:ChatGPTUser,event:SubscriptionEvent){await client.query('INSERT INTO gymos.subscription_events(id,tenant_id,kind,plan_id,mode,amount_minor,currency,ends_at,actor,note) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[randomUUID(),event.tenantId,event.kind,event.planId??null,event.mode??null,event.amountMinor??null,event.currency??null,event.endsAt??null,user.userId,event.note?String(event.note).slice(0,500):null]);}
function text(value:unknown,max=120){if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw new CommercialError('invalid');return value.trim();}
const isDrift=(error:unknown)=>{const code=(error as {code?:string}|null|undefined)?.code;return code==='42P01'||code==='42703';};
// Free Supabase tier: 500 MB database. The gauge uses the same size the provider counts.
const DB_LIMIT_BYTES=500*1024*1024;
async function platformStats(client:PoolClient){
 const r=(await client.query(`SELECT pg_database_size(current_database())::bigint AS db_bytes,
  (SELECT count(*) FROM gymos.tenants WHERE name NOT LIKE '[deleted]%')::int AS clubs,
  (SELECT count(DISTINCT m.user_id) FROM gymos.tenant_memberships m JOIN gymos.tenants t ON t.id=m.tenant_id WHERE m.role='owner' AND NOT m.revoked AND t.name NOT LIKE '[deleted]%')::int AS owners,
  (SELECT count(*) FROM gymos.trial_claims c JOIN gymos.tenants t ON t.id=c.tenant_id WHERE t.name NOT LIKE '[deleted]%')::int AS trials,
  (SELECT count(*) FROM gymos.trial_claims)::int AS trials_total,
  (SELECT count(*) FROM gymos.tenant_licenses WHERE status='active' AND mode IN ('monthly','annual','perpetual') AND plan_id<>'platform-owner-free')::int AS paid,
  (SELECT count(*) FROM gymos.activation_requests WHERE status IN ('quote_requested','awaiting_payment','pending_review'))::int AS open_orders,
  (SELECT count(*) FROM gymos.tenants WHERE name NOT LIKE '[deleted]%' AND created_at>now()-interval '7 days')::int AS new7`)).rows[0];
 return{dbBytes:Number(r.db_bytes),dbLimitBytes:DB_LIMIT_BYTES,clubs:r.clubs,owners:r.owners,trials:r.trials,trialsTotal:r.trials_total,paid:r.paid,openOrders:r.open_orders,newClubs7d:r.new7};
}
export async function commercialDirectory(user:ChatGPTUser,platformView=false,cursors?:{clubs?:string|null;orders?:string|null;audit?:string|null}){if(isFirestorePersistence())return firebaseDirectory(user,platformView);return commercialTransaction(user,async(client,platform)=>{
 if(platformView&&!platform)throw new CommercialError('forbidden',403);
 let clubs:CommercialClub[]=[];
 let clubsMore=false,clubsNext:string|null=null,ordersMore=false,ordersNext:string|null=null,eventsMore=false,eventsNext:string|null=null;
 if(platformView){const clubPage=await readClubPage(client,{before:cursors?.clubs??null,size:500});clubs=clubPage.rows as unknown as CommercialClub[];clubsMore=clubPage.more;clubsNext=clubPage.next;}
 else{const memberships=(await client.query('SELECT tenant_id FROM gymos.tenant_memberships WHERE user_id=$1 AND NOT revoked ORDER BY tenant_id',[user.userId])).rows;for(const m of memberships){const club=await selectClub(client,user.userId,m.tenant_id);if(club){const license=(await client.query('SELECT * FROM gymos.tenant_licenses WHERE tenant_id=$1',[club.id])).rows[0];const requests=club.role==='owner'?(await client.query('SELECT *,transfer_day::text AS transfer_day FROM gymos.activation_requests WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 30',[club.id])).rows:[];const members=club.role==='owner'?(await client.query('SELECT user_id,name,role FROM gymos.tenant_memberships WHERE tenant_id=$1 AND NOT revoked ORDER BY role,name',[club.id])).rows:[];clubs.push({id:club.id,name:club.name,role:club.role,license,requests,members});}}}
 if(!platformView)clubs=await appendPlatformClubs(client,platform,clubs,ownerComplimentary(platform,user.userId));
 // A club owner sees the published catalogue: the same prices the public pricing page
 // shows, so the plan they are asked to pay for is never a name without a number.
 const plans=(await client.query(platformView?'SELECT * FROM gymos.commercial_plans ORDER BY id':"SELECT * FROM gymos.commercial_plans WHERE published AND id IN('basic','standard','pro') ORDER BY monthly_minor")).rows;
 const settingsRow=(await client.query('SELECT payload,revision FROM gymos.platform_settings WHERE id=1')).rows[0];
 const settings=settingsRow||{payload:{company:'',support:'',instapayAddress:'',walletNumber:'',paymentInstructions:'',terms:'',privacy:''},revision:0};
 const orderPage=platformView?await readOrderPage(client,{before:cursors?.orders??null,size:200}):null;const orders=(orderPage?.rows??[]) as unknown as Order[];ordersMore=orderPage?.more??false;ordersNext=orderPage?.next??null;
 const auditPage=platformView?await readCommercialAuditPage(client,{before:cursors?.audit??null,size:100}):null;const events=(auditPage?.rows??[]) as unknown as CommercialDirectory['events'];eventsMore=auditPage?.more??false;eventsNext=auditPage?.next??null;
 const stats=platformView?await platformStats(client):undefined;
 // The support session that is running right now, if any: the platform page used to offer «end the
 // current support session» with no session open and no club named (23 December 2026). One row, the
 // actor's own, unexpired and not yet ended.
 const supportRow=platformView?(await client.query("SELECT s.tenant_id,t.name AS club_name,s.details->>'expiresAt' AS expires_at FROM gymos.commercial_audit s JOIN gymos.tenants t ON t.id=s.tenant_id WHERE s.actor=$1 AND s.action='support.started' AND (s.details->>'expiresAt')::timestamptz>clock_timestamp() AND NOT EXISTS(SELECT 1 FROM gymos.commercial_audit e WHERE e.actor=s.actor AND e.action='support.ended' AND e.details->>'session'=s.id) ORDER BY s.at DESC LIMIT 1",[user.userId])).rows[0]:null;
 const support=supportRow?{tenantId:String(supportRow.tenant_id),clubName:String(supportRow.club_name??''),expiresAt:String(supportRow.expires_at??'')}:null;
 const trialUsed=(await client.query('SELECT owner_id FROM gymos.trial_claims WHERE owner_id=$1',[user.userId])).rowCount!==0;return{account:{name:user.displayName,email:user.email,avatarUrl:user.avatarUrl,uploadedAvatar:user.uploadedAvatar},platform,ownerComplimentary:ownerComplimentary(platform,user.userId),support,clubs,clubsMore,clubsNext,plans,settings,orders,ordersMore,ordersNext,events,eventsMore,eventsNext,trialUsed,stats};
 });}
export async function commercialAction(user:ChatGPTUser,body:Record<string,unknown>){if(isFirestorePersistence())return firebaseAction(user,body);return commercialTransaction(user,(client,platform)=>commercialWork(client,platform,user,body));}
export async function commercialWork(client:PoolClient,platform:boolean,user:ChatGPTUser,body:Record<string,unknown>){
 const action=body.action;
 if(action==='create'||action==='setup'){
  if(action==='setup'&&(typeof body.requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.requestId)||typeof body.startTrial!=='boolean'))throw new CommercialError('invalid');
  // Limit repeated self-service registrations, including pending clubs.
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[user.userId]);
  if(action==='setup'){const existing=await selectClub(client,user.userId,String(body.requestId));if(existing){if(existing.role!=='owner'||existing.name!==text(body.name))throw new CommercialError('conflict',409);return{id:existing.id,created:false};}}
  const complimentary=ownerComplimentary(platform,user.userId);
  const count=Number((await client.query("SELECT count(*) FROM gymos.tenant_memberships WHERE user_id=$1 AND role='owner' AND NOT revoked",[user.userId])).rows[0].count);if(count>=20&&!complimentary)throw new CommercialError('clubLimit',403);
  const id=action==='setup'?String(body.requestId):randomUUID(),name=text(body.name),key='tenant:'+id;await client.query("SELECT set_config('app.tenant',$1,true)",[id]);
  await client.query('INSERT INTO gymos.tenants(id,storage_key,name,created_by) VALUES($1,$2,$3,$4)',[id,key,name,user.userId]);
  await client.query("INSERT INTO gymos.tenant_memberships(tenant_id,user_id,role,name) VALUES($1,$2,'owner',$3)",[id,user.userId,user.displayName]);
  await client.query("INSERT INTO gymos.tenant_licenses(tenant_id,plan_id,mode,status,limits) SELECT $1,id,'monthly','pending',limits FROM gymos.commercial_plans WHERE id='custom' AND published",[id]);
  await client.query("SELECT set_config('app.gym_owner',$1,true)",[key]);const {seedNewClubDefaults}=await import('./club-defaults');const state=seedNewClubDefaults(emptyState());state.settings.name=name;await client.query('INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,0,$3)',[key,JSON.stringify(state),new Date().toISOString()]);const {writeEntityLayout}=await import('./entity-state.ts');await writeEntityLayout(client,key,state);await audit(client,user,id,'club.created');
  if(complimentary){
   await client.query("INSERT INTO gymos.commercial_plans(id,name,currency,monthly_minor,annual_minor,perpetual_minor,maintenance_minor,limits,published) VALUES($1,'استخدام صاحب المنصة - مجاني','EGP',0,0,0,0,$2,false) ON CONFLICT(id) DO NOTHING",[OWNER_FREE_PLAN,JSON.stringify(OWNER_FREE_LIMITS)]);
   await client.query("UPDATE gymos.tenant_licenses SET plan_id=$1,mode='perpetual',status='active',starts_at=now(),ends_at=NULL,maintenance_until=NULL,grace_until=NULL,cancelled_at=NULL,cancel_reason=NULL,limits=$2,revision=revision+1,updated_at=now() WHERE tenant_id=$3",[OWNER_FREE_PLAN,JSON.stringify(OWNER_FREE_LIMITS),id]);
   await audit(client,user,id,'license.owner_complimentary',{reason:'Verified platform owner personal club; no charge or renewal'});
  }else if((action==='create'&&body.startTrial!==false)||(action==='setup'&&body.startTrial))await commercialWork(client,platform,user,{action:'trial.start',tenant:id}); /* a club created through the ordinary flow starts its free trial immediately: the pricing page promises 14 days, and a club that lands on a pending licence accepts typing while the server refuses every write. A paid plan still goes through manual activation. */
  return{id,created:true};
 }
 // Plans, their prices and what each plan includes belong to the platform owner alone:
 // club owners, managers and staff are refused here and never reach the write.
 if(action==='plan'&&!platform)throw new CommercialError('platformOwnerOnly',403);
 if(['settings','plan','quote','approve','reject','suspend','resume','club.update','club.delete','license.grant'].includes(String(action))){
  if(!platform)throw new CommercialError('forbidden',403);
  if(action==='club.update'){
   const id=text(body.tenant),name=text(body.name,120);
   await client.query("SELECT set_config('app.tenant',$1,true)",[id]);
   const existing=(await client.query('SELECT id,storage_key FROM gymos.tenants WHERE id=$1 FOR UPDATE',[id])).rows[0];
   if(!existing)throw new CommercialError('notFound',404);
   const current=(await client.query('SELECT * FROM gymos.tenant_licenses WHERE tenant_id=$1 FOR UPDATE',[id])).rows[0] as License|undefined;
   if(!current||current.revision!==body.revision)throw new CommercialError('conflict',409);
   const mode=['trial','monthly','annual','perpetual'].includes(String(body.mode))?String(body.mode):current.mode;
   const status=['pending','active','suspended'].includes(String(body.status))?String(body.status):current.status;
   const cap=body.limits?limits(body.limits):current.limits;
   const endsRaw=typeof body.ends_at==='string'?body.ends_at.trim():'';
   const endsAt=mode==='perpetual'||!endsRaw?null:(Number.isFinite(Date.parse(endsRaw))?new Date(endsRaw.length===10?endsRaw+'T23:59:59.000Z':endsRaw).toISOString():(()=>{throw new CommercialError('date');})());
   await client.query('UPDATE gymos.tenants SET name=$1 WHERE id=$2',[name,id]);
   // Activating a licence with no start date used to leave starts_at NULL, and a NULL start is a
// licence that never locks (licensing.ts, missingStart). The moment of activation is the start.
   await client.query("UPDATE gymos.tenant_licenses SET mode=$1,status=$2,ends_at=$3,grace_until=$4,limits=$5,starts_at=CASE WHEN $2='active' AND starts_at IS NULL THEN now() ELSE starts_at END,revision=revision+1,updated_at=now() WHERE tenant_id=$6",[mode,status,endsAt,current.cancelled_at?null:graceUntilFor(endsAt),JSON.stringify(cap),id]);
   await audit(client,user,id,'club.updated',{name,mode,status,ends_at:endsAt,limits:cap});
   return{ok:true};
  }
  if(action==='club.delete'){
   if(body.confirm!=='DELETE_CLUB')throw new CommercialError('confirmation');
   const id=text(body.tenant);
   await client.query("SELECT set_config('app.tenant',$1,true)",[id]);
   const existing=(await client.query('SELECT id,storage_key,name FROM gymos.tenants WHERE id=$1 FOR UPDATE',[id])).rows[0] as {id:string;storage_key:string;name:string}|undefined;
   if(!existing)throw new CommercialError('notFound',404);
   await client.query("SELECT set_config('app.gym_owner',$1,true)",[existing.storage_key]);
   // The audit row is written by delete_club_state itself (20261223200000_club_delete_audit_and_owner_version.sql),
   // so a delete that never goes through this function is recorded too. Writing it here as well would
   // put two `club.deleted` rows on every real delete. Only the note travels; the function reads the
   // name before the row is gone.
   const note=typeof body.note==='string'?body.note.trim().slice(0,500):'';
   // The state row goes first, for two reasons. It IS the club: if it cannot be deleted, nothing
   // else should be, so the failure comes before any row is touched and the transaction rolls back
   // with the club whole. The one exception is member_code_access, immediately below: it is the only
   // child that does not cascade, so it has to be gone before the state row can go at all. Both
   // statements are in the same transaction, so a state row that survives still rolls the codes back. And its AFTER DELETE trigger writes a gym_owner_version row for this owner
   // (20261121190000_owner_change_version.sql), which the sweep below then removes instead of leaving
   // it behind as an orphan - it did leave one, before this ordering.
   // gymos_app holds no DELETE on gym_states (20261222120000_club_delete_state_function.sql), so the
   // row goes through a narrow definer function, and this is the one step not allowed to fail quietly:
   // returning ok with the row still there would be a lie to the platform owner who just confirmed a
   // permanent delete.
   // member_code_access is the one child of the state row that does not cascade: its owner_id
   // references gymos.gym_states(user_id) with no ON DELETE action
   // (20261023213044_member_private_code_sessions.sql:2), while the other eight foreign keys onto
   // gym_states all cascade. So the state row cannot go while a member code exists - and every club
   // that ever issued a member code has one - which is what made club.delete fail with a 500 for a
   // real club while the suite passed on a club that had no codes. It goes first, in this same
   // transaction; its own children (member_code_sessions, and the sign-in table from
   // 20261216235500_member_phone_code_signin.sql) cascade from it, so one statement clears the
   // subtree. The schema is deliberately left alone: ON DELETE CASCADE here is a production schema
   // change with its own approval, and the ordering does not need it.
   try{await client.query('DELETE FROM gymos.member_code_access WHERE owner_id=$1',[existing.storage_key]);}
   catch{throw new CommercialError('clubStateNotDeleted',500);}
   let stateRemoved:unknown;
   await client.query("SELECT set_config('app.delete_note',$1,true)",[note]);
   try{stateRemoved=(await client.query('SELECT gymos.delete_club_state($1) AS removed',[existing.storage_key])).rows[0]?.removed;}
   catch{throw new CommercialError('clubStateNotDeleted',500);}
   // 0 is "there was no state row": a club created and never opened. The function itself raises when
   // a row survives the delete, so the only thing this checks is that the answer is a count at all -
   // anything else (undefined, a string, a negative) means the call did not do what it says.
   if(!Number.isInteger(Number(stateRemoved))||Number(stateRemoved)<0)throw new CommercialError('clubStateNotDeleted',500);
   for(const tbl of ['gymos.invoice_allocation_refs_state','gymos.member_portal_access','gymos.push_subscriptions','gymos.gym_photos','gymos.gym_entities','gymos.gym_activity_archive','gymos.gym_recovery_photos','gymos.gym_recovery','gymos.gym_access','gymos.workspace_events','gymos.workspace_outbox','gymos.member_faces','gymos.whatsapp_outbox','gymos.whatsapp_rules','gymos.whatsapp_connections','gymos.whatsapp_sessions','gymos.whatsapp_messages','gymos.whatsapp_inbound_dedup','gymos.gym_invites','gymos.gym_entity_counters','gymos.gym_member_summaries','gymos.gym_owner_version','gymos.membership_cards','gymos.card_number_counters','gymos.invoice_allocation_refs','gymos.gym_backup_transfers','gymos.gym_backup_sections','gymos.gym_backup_sessions']){
    await client.query(`SAVEPOINT sp_del`);
    try{await client.query(`DELETE FROM ${tbl} WHERE owner_id=$1 OR user_id=$1`,[existing.storage_key]);}
    catch(first){
     await client.query('ROLLBACK TO SAVEPOINT sp_del');
     try{await client.query(`DELETE FROM ${tbl} WHERE owner_id=$1`,[existing.storage_key]);}
     catch(second){
      await client.query('ROLLBACK TO SAVEPOINT sp_del');
      try{await client.query(`DELETE FROM ${tbl} WHERE user_id=$1`,[existing.storage_key]);}
      catch(third){
       await client.query('ROLLBACK TO SAVEPOINT sp_del');
       // A table or column this deployment does not have is drift, and skipping it is why the savepoint is here. Any other failure means the club's rows are still there: name the table and stop. A delete that reports success and leaves rows behind is a lie.
       if(!isDrift(first)&&!isDrift(second)&&!isDrift(third))throw new CommercialError('clubDeleteFailed:'+tbl,500);
      }
     }
    }
    await client.query('RELEASE SAVEPOINT sp_del');
   }
   for(const tbl of ['gymos.support_requests','gymos.trial_claims','gymos.subscription_events','gymos.activation_requests','gymos.tenant_licenses','gymos.tenant_memberships']){
    await client.query(`SAVEPOINT sp_t`);
    try{await client.query(`DELETE FROM ${tbl} WHERE tenant_id=$1`,[id]);}catch{await client.query('ROLLBACK TO SAVEPOINT sp_t');}
    await client.query('RELEASE SAVEPOINT sp_t');
   }
   await client.query(`SAVEPOINT sp_audit`);
   try{await client.query('UPDATE gymos.commercial_audit SET tenant_id=NULL WHERE tenant_id=$1',[id]);}catch{await client.query('ROLLBACK TO SAVEPOINT sp_audit');}
   await client.query('RELEASE SAVEPOINT sp_audit');
   await client.query(`SAVEPOINT sp_tenant`);
   try{await client.query('DELETE FROM gymos.tenants WHERE id=$1',[id]);}catch{await client.query('ROLLBACK TO SAVEPOINT sp_tenant');try{await client.query('UPDATE gymos.tenants SET name=$1 WHERE id=$2',['[deleted] '+existing.name.slice(0,100),id]);}catch{await client.query('ROLLBACK TO SAVEPOINT sp_tenant');}}
   await client.query('RELEASE SAVEPOINT sp_tenant');
   return{ok:true};
  }
  // The owner's maintenance switch. Platform-owner only, and it writes the flag proxy.ts reads
  // through app/lib/maintenance-mode.ts. Turning it on does not take effect instantly: the reader
  // keeps its last answer for five seconds, so the console says so instead of pretending.
  if(action==='maintenance'){
   if(!platform)throw new CommercialError('forbidden',403);
   const on=body.on===true;
   const row=(await client.query('SELECT payload FROM gymos.platform_settings WHERE id=1')).rows[0] as {payload?:Record<string,unknown>}|undefined;
   const previous=(row?.payload?.maintenance??{}) as {on?:boolean;since?:string|null};
   const maintenance={on,since:on?(previous.since&&previous.on===true?previous.since:new Date().toISOString()):null,by:user.userId};
   await client.query('UPDATE gymos.platform_settings SET payload=$1, revision=revision+1 WHERE id=1',[{...(row?.payload??{}),maintenance}]);
   await audit(client,user,null,'maintenance',{on});
   return{ok:true,maintenance};
  }
  if(action==='settings'){const walletNumber=String(body.walletNumber??'').replace(/\s+/g,'');if(walletNumber&&!/^\+?\d{8,15}$/.test(walletNumber))throw new CommercialError('invalid');const payload={company:text(body.company),support:String(body.support??'').slice(0,300),instapayAddress:String(body.instapayAddress??'').trim().slice(0,120),walletNumber,paymentInstructions:String(body.paymentInstructions??'').slice(0,4000),terms:String(body.terms??'').slice(0,8000),privacy:String(body.privacy??'').slice(0,8000)};const changed=await client.query('UPDATE gymos.platform_settings SET payload=$1,revision=revision+1 WHERE id=1 AND revision=$2',[JSON.stringify(payload),body.revision]);if(!changed.rowCount)throw new CommercialError('conflict',409);await audit(client,user,null,'settings.updated');return{ok:true};}
  if(action==='plan'){const id=text(body.id,50);if(!/^[a-z0-9-]+$/.test(id)||id==='legacy')throw new CommercialError('invalid');const cap=limits(body.limits);if(cap.branches>100||cap.members>10000)throw new CommercialError('limits');const name=text(body.name,100),currency=text(body.currency,3).toUpperCase();if(!/^[A-Z]{3}$/.test(currency))throw new CommercialError('invalid');const prices=['monthly','annual','perpetual','maintenance'].map(mode=>priceMinor(body[mode],true));
   const before=(await client.query('SELECT features,limits,monthly_minor,annual_minor FROM gymos.commercial_plans WHERE id=$1',[id])).rows[0] as {features?:unknown;limits?:unknown;monthly_minor?:number|null;annual_minor?:number|null}|undefined;
   // The editor sends four keys (app/plan-editor.tsx:14) and planFeatureSet starts from all-on, so
   // writing what it sent straight to the row turned the three Pro differences back on for Basic and
   // Standard on the first save. Every key the editor did not send keeps the value already stored.
   const stored=before?planFeatureSet(before.features):null;
   const submitted=planFeatureSet(body.features);
   const sent=new Set(Object.keys((body.features??{}) as Record<string,unknown>));
   const features=mergePlanFeatures(stored,submitted,sent);
   const result=await client.query('INSERT INTO gymos.commercial_plans(id,name,currency,monthly_minor,annual_minor,perpetual_minor,maintenance_minor,limits,features,published) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(id) DO UPDATE SET name=excluded.name,currency=excluded.currency,monthly_minor=excluded.monthly_minor,annual_minor=excluded.annual_minor,perpetual_minor=excluded.perpetual_minor,maintenance_minor=excluded.maintenance_minor,limits=excluded.limits,features=excluded.features,published=excluded.published,revision=gymos.commercial_plans.revision+1 WHERE gymos.commercial_plans.revision=$11 RETURNING id',[id,name,currency,...prices,JSON.stringify(cap),JSON.stringify(features),body.published===true,body.revision??0]);if(!result.rowCount)throw new CommercialError('conflict',409);const beforeFeatures=before?planFeatureSet(before.features):null;const changedFeatures=PLAN_FEATURES.filter(key=>beforeFeatures!==null&&beforeFeatures[key]!==features[key]);await audit(client,user,null,'plan.saved',{id,features:{before:beforeFeatures,after:features},changedFeatures,limits:{before:before?.limits??null,after:cap}});return{ok:true};}
  if(action==='suspend'||action==='resume'){const id=text(body.tenant);await client.query('SELECT id FROM gymos.tenants WHERE id=$1 FOR UPDATE',[id]);const result=await client.query("UPDATE gymos.tenant_licenses SET status=$1,revision=revision+1,updated_at=now() WHERE tenant_id=$2 AND revision=$3"+(action==='resume'?' AND starts_at IS NOT NULL':'')+"",[action==='suspend'?'suspended':'active',id,body.revision]);if(!result.rowCount)throw new CommercialError('conflict',409);const note=text(body.note,1000);await audit(client,user,id,'license.'+action,{note});await subscriptionEvent(client,user,{tenantId:id,kind:action==='suspend'?'suspended':'resumed',note});return{ok:true};}
  if(action==='license.grant'){
   if(!platform)throw new CommercialError('forbidden',403);
   const id=text(body.tenant),note=text(body.note,1000),mode=String(body.mode??'monthly');
   if(!['monthly','annual','trial','perpetual','maintenance'].includes(mode))throw new CommercialError('invalid');
   const day=(value:unknown)=>{const raw=String(value??'').trim();
    // A day that does not exist is refused, not rolled forward: '2026-02-31' used to become
    // 3 March on an order's transfer day without anyone being told.
    if(!isRealDay(raw))throw new CommercialError('invalid');
    return new Date(raw+'T00:00:00.000Z').toISOString();};
   const starts=day(body.starts),ends=mode==='perpetual'?null:day(body.ends);
   if(ends&&Date.parse(ends)<=Date.parse(starts))throw new CommercialError('invalid');
   await client.query('SELECT id FROM gymos.tenants WHERE id=$1 FOR UPDATE',[id]);
   const result=await client.query("UPDATE gymos.tenant_licenses SET status='active',mode=$1,starts_at=$2,ends_at=$3,grace_until=$4,cancelled_at=NULL,cancel_reason=NULL,revision=revision+1,updated_at=now() WHERE tenant_id=$5",[mode,starts,ends,graceUntilFor(ends),id]);
   if(!result.rowCount)throw new CommercialError('notFound',404);
   await audit(client,user,id,'license.grant',{mode,starts,ends,note});await subscriptionEvent(client,user,{tenantId:id,kind:mode==='trial'?'trial_started':'activated',mode,endsAt:ends,note});
   return{ok:true};
  }
  const order=(await client.query('SELECT * FROM gymos.activation_requests WHERE id=$1 FOR UPDATE',[text(body.id)])).rows[0];if(!order)throw new CommercialError('notFound',404);
  if(action==='quote'){if(order.status!=='quote_requested')throw new CommercialError('conflict',409);await client.query("UPDATE gymos.activation_requests SET expected_minor=$1,status='awaiting_payment',review_note=$2 WHERE id=$3",[(()=>{const amount=priceMinor(body.amount);if(amount===null||amount<=0)throw new CommercialError('amount');return amount;})(),text(body.note,1000),order.id]);await audit(client,user,order.tenant_id,'order.quoted',{id:order.id});return{ok:true};}
  if(order.status!=='pending_review')throw new CommercialError('conflict',409);
  const review=text(body.note,1000),note=[order.review_note,review].filter(Boolean).join('\n\n');
  if(action==='approve'){
   const reference=String(order.transfer_ref??'').normalize('NFKC').replace(/\s+/g,'').toUpperCase();if(!reference)throw new CommercialError('paymentMismatch',409);
   await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['gymos-transfer:'+reference]);
   if((await client.query("SELECT id FROM gymos.activation_requests WHERE upper(regexp_replace(transfer_ref,'[[:space:]]','','g'))=$1 AND id<>$2 LIMIT 1",[reference,order.id])).rowCount)throw new CommercialError('paymentAlreadyUsed',409);
   await client.query('SELECT id FROM gymos.tenants WHERE id=$1 FOR UPDATE',[order.tenant_id]);
   if(body.confirm!=='VERIFIED_TRANSFER'||order.expected_minor===null||order.paid_minor===null||BigInt(order.expected_minor)!==BigInt(order.paid_minor))throw new CommercialError('paymentMismatch',409);
   const current=normalizeLicense((await client.query('SELECT * FROM gymos.tenant_licenses WHERE tenant_id=$1 FOR UPDATE',[order.tenant_id])).rows[0] as License);
   const plan=(await client.query('SELECT * FROM gymos.commercial_plans WHERE id=$1',[order.plan_id])).rows[0];const grant=licenseGrant(current,order.mode,new Date().toISOString());await subscriptionEvent(client,user,{tenantId:order.tenant_id,kind:'payment_approved',planId:order.plan_id,mode:order.mode,amountMinor:Number(order.paid_minor),currency:order.currency,endsAt:grant.ends_at});await subscriptionEvent(client,user,{tenantId:order.tenant_id,kind:activationKind(current.mode),planId:order.plan_id,mode:order.mode,amountMinor:Number(order.paid_minor),currency:order.currency,endsAt:grant.ends_at});
   await client.query("UPDATE gymos.tenant_licenses SET plan_id=$1,mode=$2,status='active',starts_at=$3,ends_at=$4,maintenance_until=$5,grace_until=$6,cancelled_at=NULL,cancel_reason=NULL,limits=$7,revision=revision+1,updated_at=now() WHERE tenant_id=$8",[order.mode==='maintenance'?current.plan_id:plan.id,grant.mode,grant.starts_at,grant.ends_at,grant.maintenance_until,grant.grace_until,JSON.stringify(order.mode==='maintenance'?current.limits:limits(order.entitlements)),order.tenant_id]);
  }
  await client.query('UPDATE gymos.activation_requests SET status=$1,review_note=$2,reviewed_at=now(),reviewed_by=$3 WHERE id=$4',[action==='approve'?'approved':'rejected',note,user.userId,order.id]);await audit(client,user,order.tenant_id,'order.'+action,{id:order.id});if(action==='reject')await subscriptionEvent(client,user,{tenantId:order.tenant_id,kind:'payment_rejected',planId:order.plan_id,mode:order.mode,amountMinor:order.paid_minor===null?null:Number(order.paid_minor),currency:order.currency,note:review});return{ok:true};
 }
 const club=await selectClub(client,user.userId,text(body.tenant),platform);if(!club)throw new CommercialError('forbidden',403);
 if(action==='select'){if(ownerComplimentary(platform,user.userId))await audit(client,user,club.id,'platform.club.opened');return{id:club.id};}
 if(club.role!=='owner')throw new CommercialError('forbidden',403);
 if(action==='trial.start'){try{const result=await client.query('SELECT gymos.start_public_trial($1) AS trial',[club.id]);const trial=result.rows[0].trial??{};await subscriptionEvent(client,user,{tenantId:club.id,kind:'trial_started',mode:'trial',endsAt:trial.endsAt??trial.ends_at??null});return{ok:true,...trial,id:club.id};}catch(e){const message=e instanceof Error?e.message:'';if(message.includes('trial_used'))throw new CommercialError('trialUsed',409);if(message.includes('trial_unavailable'))throw new CommercialError('trialUnavailable',409);throw e;}}
 if(action==='license.cancel'||action==='license.uncancel'){
  // Cancellation runs to the end of the paid period and then locks with no grace;
  // the database function owns the privilege boundary and the audit row.
  try{const result=await client.query('SELECT gymos.set_subscription_cancelled($1,$2,$3) AS subscription',[club.id,action==='license.cancel',typeof body.reason==='string'?body.reason.slice(0,500):null]);const sub=result.rows[0].subscription??{};if(action==='license.cancel')await subscriptionEvent(client,user,{tenantId:club.id,kind:'cancelled',endsAt:sub.endsAt??null,note:typeof body.reason==='string'?body.reason.slice(0,500):null});return{ok:true,...sub,id:club.id};}
  catch(e){const message=e instanceof Error?e.message:'';if(message.includes('cancel_unavailable'))throw new CommercialError('cancelUnavailable',409);if(message.includes('cancel_forbidden'))throw new CommercialError('forbidden',403);throw e;}
 }
 if(action==='owner.add'||action==='owner.remove'){
  if(body.confirm!=='CHANGE_OWNERSHIP')throw new CommercialError('confirmation');
  await client.query('SELECT id FROM gymos.tenants WHERE id=$1 FOR UPDATE',[club.id]);
  const target=text(body.user),membership=(await client.query('SELECT role FROM gymos.tenant_memberships WHERE tenant_id=$1 AND user_id=$2 AND NOT revoked FOR UPDATE',[club.id,target])).rows[0];if(!membership)throw new CommercialError('notFound',404);
  if(action==='owner.add'){if(membership.role==='owner')throw new CommercialError('conflict',409);await client.query("UPDATE gymos.tenant_memberships SET role='owner',branches=NULL WHERE tenant_id=$1 AND user_id=$2",[club.id,target]);}
  else{if(membership.role!=='owner')throw new CommercialError('invalid');const owners=Number((await client.query("SELECT count(*) FROM gymos.tenant_memberships WHERE tenant_id=$1 AND role='owner' AND NOT revoked",[club.id])).rows[0].count);if(owners<=1)throw new CommercialError('lastOwner',409);await client.query('UPDATE gymos.tenant_memberships SET revoked=true WHERE tenant_id=$1 AND user_id=$2',[club.id,target]);await client.query("SELECT set_config('app.gym_owner',$1,true)",[club.storage_key]);await client.query('UPDATE gymos.gym_access SET revoked=1 WHERE owner_id=$1 AND user_id=$2',[club.storage_key,target]);}
  await audit(client,user,club.id,action,{user:target});return{ok:true};
 }
 if(action==='order'){
  const mode=body.mode;if(!['monthly','annual','perpetual','maintenance'].includes(String(mode)))throw new CommercialError('invalid');
  const currentAgreement=(await client.query('SELECT * FROM gymos.tenant_licenses WHERE tenant_id=$1',[club.id])).rows[0] as License;const agreementId=currentAgreement.status==='pending'?'custom':currentAgreement.plan_id;
  // A club may buy a plan from the published catalogue: when the request names one, that
  // plan's price and branch count are the ones quoted, so the total the owner read before
  // sending is the total recorded here. A named plan that is not published is refused
  // rather than silently quoted as the old agreement.
  const requestedPlan=mode==='maintenance'?'':text(body.planId);
  const chosenPlan=requestedPlan?(await client.query('SELECT * FROM gymos.commercial_plans WHERE id=$1 AND published',[requestedPlan])).rows[0]:undefined;
  if(requestedPlan&&!chosenPlan)throw new CommercialError('invalid');
  const plan=chosenPlan??(await client.query('SELECT * FROM gymos.commercial_plans WHERE id=$1',[agreementId])).rows[0];if(!plan)throw new CommercialError('invalid');
  if(mode==='maintenance'){const current=(await client.query('SELECT * FROM gymos.tenant_licenses WHERE tenant_id=$1',[club.id])).rows[0] as License;if(current.mode!=='perpetual'||current.plan_id!==plan.id)throw new CommercialError('maintenanceRequiresPerpetual');}
  // Branches past the plan's count are bought, not assumed: the request carries how many
  // and what they cost, so the quotation starts from the same arithmetic the pricing page
  // shows instead of from a number typed by hand.
  const extraBranches=Math.min(50,Math.max(0,Math.floor(Number(body.extraBranches??0)||0)));
  const agreementLimits=limits(chosenPlan?plan.limits:(currentAgreement.status==='pending'?plan.limits:currentAgreement.limits));
  const quote=quoteSubscription({monthlyMinor:Number(plan.monthly_minor??0),annualMinor:Number(plan.annual_minor??0),extraBranchMinor:Number(plan.extra_branch_minor??0),includedBranches:Number(agreementLimits.branches??0)},mode==='annual'?'annual':'monthly',Number(agreementLimits.branches??0)+extraBranches);
  const amount=listedOrderAmount(plan.id,String(mode),quote.totalMinor),id=randomUUID();await client.query('INSERT INTO gymos.activation_requests(id,tenant_id,user_id,plan_id,mode,status,expected_minor,currency,entitlements) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,club.id,user.userId,plan.id,mode,amount===null?'quote_requested':'awaiting_payment',amount,plan.currency,JSON.stringify({...agreementLimits,extraBranches,extraBranchMinor:Number(plan.extra_branch_minor??0),quoteMinor:quote.totalMinor,quoteExtrasMinor:quote.extrasMinor})]);await audit(client,user,club.id,'order.created',{id,extraBranches,listed:amount!==null});return{ok:true,id,extraBranches,quoteMinor:quote.totalMinor,expectedMinor:amount,status:amount===null?'quote_requested':'awaiting_payment'};
 }
 const order=(await client.query('SELECT * FROM gymos.activation_requests WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[text(body.id),club.id])).rows[0];if(!order)throw new CommercialError('notFound',404);
 if(action==='cancel'){if(!['quote_requested','awaiting_payment','pending_review'].includes(order.status))throw new CommercialError('conflict',409);await client.query("UPDATE gymos.activation_requests SET status='cancelled' WHERE id=$1",[order.id]);}
 else if(action==='transfer'){if(order.status!=='awaiting_payment')throw new CommercialError('conflict',409);const day=text(body.day,10);if(!isClubDayNotAfterToday(day))throw new CommercialError('date');const paid=priceMinor(body.amount);await client.query("UPDATE gymos.activation_requests SET transfer_ref=$1,transfer_day=$2,paid_minor=$3,note=$4,status='pending_review' WHERE id=$5",[text(body.reference,200).normalize('NFKC').replace(/\s+/g,'').toUpperCase(),day,paid,String(body.note??'').slice(0,1000),order.id]);await audit(client,user,club.id,'order.transfer',{id:order.id});await subscriptionEvent(client,user,{tenantId:club.id,kind:'payment_submitted',planId:order.plan_id,mode:order.mode,amountMinor:paid,currency:order.currency});return{ok:true,reviewAlert:{club:club.name,plan:order.plan_id,mode:order.mode,amountMinor:paid,currency:order.currency,orderId:order.id}};}
 else throw new CommercialError('invalid');
 await audit(client,user,club.id,'order.'+action,{id:order.id});return{ok:true};
 }
