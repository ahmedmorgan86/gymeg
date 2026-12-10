import {getChatGPTUser} from '../../../chatgpt-auth';
import {getPool} from '../../../lib/database';
import {reply,sameOrigin} from '../../../lib/server-workspace';
import {STAFF_DEVICE_TTL_DAYS,authorityAllows,digestToken,isStaffDeviceClient,newDeviceId,newDeviceToken,staffAuthority} from '../../../lib/staff-device';
import {StaffDeviceUnconfigured,requireStaffDeviceMinter} from '../../../lib/staff-device-session';
export const dynamic='force-dynamic';

/**
 * Enrol this device for fingerprint sign-in, from the manager or support app.
 *
 * Called while the person is signed in. The token it returns is sealed by the
 * app behind an Android Keystore key that needs a biometric for every use, and
 * only its sha256 is kept here. The device is bound to the authority the caller
 * has at this moment; the sign-in route re-checks it before minting a session.
 */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 try{
  const user=await getChatGPTUser();
  if(!user)return reply({error:'unauthorized'},401);
  const raw=await request.text();
  if(raw.length>512)return reply({error:'invalid'},413);
  let body:{client?:unknown};
  try{body=JSON.parse(raw||'{}') as {client?:unknown};}catch{return reply({error:'invalid'},400);}
  const client=isStaffDeviceClient(body.client)?body.client:null;
  if(!client)return reply({error:'invalid'},400);
  // No key means no device may enrol: a credential that could never sign in is
  // worse than no credential, so this refuses before writing anything.
  try{requireStaffDeviceMinter();}catch(error){if(error instanceof StaffDeviceUnconfigured)return reply({error:'unconfigured'},503);throw error;}
  const authority=await staffAuthority(user.userId);
  if(!authorityAllows(client,authority))return reply({error:'forbidden'},403);
  const token=newDeviceToken(),deviceId=newDeviceId(),digest=digestToken(token);
  const label=(user.fullName||user.displayName||user.email||'Staff').trim().slice(0,80);
  const pool=getPool();
  const epoch=(await pool.query('SELECT version FROM gymos.staff_device_epoch WHERE user_id=$1',[user.userId])).rows[0] as {version?:unknown}|undefined;
  const version=Number(epoch?.version??1);
  const expiresAt=new Date(Date.now()+STAFF_DEVICE_TTL_DAYS*86400000).toISOString();
  // Anything stale is worthless: a revoked row, an expired one, or one bound to
  // an older epoch goes instead of piling up per device.
  await pool.query('DELETE FROM gymos.staff_device_credentials WHERE user_id=$1 AND (revoked OR expires_at<=now() OR version<>$2)',[user.userId,version]);
  await pool.query(
   'INSERT INTO gymos.staff_device_credentials(token_hash,device_id,user_id,email,client,label,version,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
   [digest,deviceId,user.userId,user.email,client,label,version,expiresAt],
  );
  return reply({deviceToken:token,deviceId,expiresAt,label,client});
 }catch{return reply({error:'unavailable'},503);}
}
