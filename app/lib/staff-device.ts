import {createHash,randomBytes} from 'node:crypto';
import {platformOwnerAccountId} from './platform-owner-license.ts';

/**
 * Shared pieces of staff device sign-in: which app a device belongs to, the
 * authority a device may carry, and the token shapes the routes accept.
 *
 * The staff session itself is a Supabase token pair (see staff-device-session),
 * so unlike the member flow there is no session row here: a credential only
 * earns the right to ask the server to mint one, and only while the user still
 * holds the authority the app they enrolled from requires.
 */

export const STAFF_DEVICE_CLIENTS=['android-management','android-support'] as const;
export type StaffDeviceClient=(typeof STAFF_DEVICE_CLIENTS)[number];

export function isStaffDeviceClient(value:unknown):value is StaffDeviceClient{
 return value==='android-management'||value==='android-support';
}

/** 30 days, shorter than the member credential: this one belongs to a staff account. */
export const STAFF_DEVICE_TTL_DAYS=30;

/** Opaque token: the app stores what the server issued and never parses it. */
export function deviceTokenShape(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const trimmed=value.trim();
 if(trimmed.length<32||trimmed.length>200)return null;
 return /^[A-Za-z0-9_-]+$/.test(trimmed)?trimmed:null;
}

export const digestToken=(token:string)=>createHash('sha256').update(token).digest('hex');

export const newDeviceToken=()=>randomBytes(32).toString('hex');
export const newDeviceId=()=>randomBytes(8).toString('hex');

export type StaffAuthority='platform'|'club'|null;

/**
 * What this user may reach right now, read from the tables that already decide
 * it elsewhere: gymos.platform_admins for the platform (support) console, and a
 * live club membership for the manager console. A revoked or inactive
 * membership and a deleted club do not count.
 */
export async function staffAuthority(userId:string):Promise<StaffAuthority>{
 // The platform owner is bound by GYMOS_PLATFORM_OWNER_ACCOUNT_ID (app/lib/platform-owner-license.ts),
 // which is how the owner is identified everywhere else in the app. That binding IS the grant: the
 // owner carries platform authority even when gymos.platform_admins has no row for them, and an
 // unset or invalid binding grants nothing, so this fails closed exactly like the licence module.
 if(platformOwnerAccountId()===userId)return'platform';
 // Loaded lazily so this module stays importable (and testable) without a pool.
 const {getPool}=await import('./database.ts');
 const client=await getPool().connect();
 try{
  // gymos.tenants and gymos.tenant_memberships are FORCE row-level-security tables: their
  // policy only shows rows for the current actor, tenant, gym owner or platform. An unscoped
  // connection sees nothing at all, which read every real membership as absent and denied
  // every club owner and manager. Naming this user as the actor makes the policy show exactly
  // their own memberships, which is what this check wants, and grants nothing wider.
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.actor',$1,true)",[userId]);
  const platform=(await client.query('SELECT 1 FROM gymos.platform_admins WHERE user_id=$1 LIMIT 1',[userId])).rowCount===1;
  if(platform){await client.query('COMMIT');return'platform';}
  let authority:StaffAuthority=null;
  // A club's people are kept where the clubs are kept: in a Firestore deployment the
  // Postgres membership table below is empty, so asking only it would deny every owner.
  const {isFirestorePersistence}=await import('./firestore-db.ts');
  if(isFirestorePersistence()){
   const {firestoreClubAuthority}=await import('./firestore-commercial.ts');
   authority=(await firestoreClubAuthority(userId))?'club':null;
  }else{
   // Read the membership on its own: the join to gymos.tenants would need a tenant or
   // gym-owner scope the person does not carry, and the join would then hide a membership
   // that the actor scope already makes visible. The club is checked in a second read,
   // scoped to that one tenant, so nothing outside the person's own club is reachable.
   const membership=(await client.query(
    "SELECT tenant_id FROM gymos.tenant_memberships WHERE user_id=$1 AND NOT revoked AND role IN ('owner','manager') LIMIT 1",
    [userId],
   )).rows[0] as {tenant_id?:unknown}|undefined;
   const tenantId=typeof membership?.tenant_id==='string'?membership.tenant_id:null;
   if(tenantId){
    await client.query("SELECT set_config('app.tenant',$1,true)",[tenantId]);
    const live=(await client.query("SELECT 1 FROM gymos.tenants WHERE id=$1 AND name NOT LIKE '[deleted]%' LIMIT 1",[tenantId])).rowCount===1;
    authority=live?'club':null;
   }
  }
  await client.query('COMMIT');
  return authority;
 }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
 finally{client.release();}
}

/** The support app needs platform authority; the manager app needs either. */
export function authorityAllows(client:StaffDeviceClient,authority:StaffAuthority):boolean{
 if(!authority)return false;
 return client==='android-support'?authority==='platform':true;
}

/** Same buckets and limits as the member flow: per token, then per caller. */
export async function staffDeviceAttemptOverLimit(work:{query:(text:string,values?:unknown[])=>Promise<{rows:Record<string,unknown>[]}>},digest:string,ip:string):Promise<boolean>{
 const {memberAttemptOverLimit}=await import('./member-device.ts');
 if(await memberAttemptOverLimit(work,digestToken('staff-device-ip:'+ip),20))return true;
 return memberAttemptOverLimit(work,digestToken('staff-device:'+digest),5);
}
