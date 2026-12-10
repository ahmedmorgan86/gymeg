import {getPool} from '../../../lib/database';
import {reply,sameOrigin,requestClientIp} from '../../../lib/server-workspace';
import {authorityAllows,deviceTokenShape,digestToken,staffAuthority,staffDeviceAttemptOverLimit} from '../../../lib/staff-device';
import {StaffDeviceUnconfigured,mintStaffSession,staffSessionCookieParts} from '../../../lib/staff-device-session';
export const dynamic='force-dynamic';

/**
 * Trade a device credential for a staff session.
 *
 * The app prompts for a biometric, decrypts the sealed token, and posts it here;
 * the answer is the same 204 plus gymos_session cookie the password and Google
 * flows set, so nothing downstream needs to know how the person signed in. The
 * session is minted fresh for this sign-in through the auth admin API, so the
 * device holds no session and nothing has to be kept in step with the browser.
 */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
 try{
  const raw=await request.text();
  if(raw.length>512)return reply({error:'invalid'},413);
  let body:{deviceToken?:unknown};
  try{body=JSON.parse(raw) as {deviceToken?:unknown};}catch{return reply({error:'invalid'},400);}
  const token=deviceTokenShape(body.deviceToken);
  if(!token)return reply({error:'expired'},401);
  const digest=digestToken(token),ip=requestClientIp(request);
  const client=await getPool().connect();
  let row:{user_id:string;email:string;client:string;device_id:string}|undefined;
  try{
   await client.query('BEGIN');
   if(await staffDeviceAttemptOverLimit(client,digest,ip)){
    await client.query('ROLLBACK');
    const limited=reply({error:'rateLimit'},429);
    limited.headers.set('Retry-After','900');
    return limited;
   }
   row=(await client.query('SELECT user_id,email,client,device_id FROM gymos.staff_device_login($1)',[digest])).rows[0];
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  if(!row)return reply({error:'expired'},401);
  // Authority is re-read on every sign-in: a revoked or inactive club membership,
  // or a platform admin row that is gone, kills the device here and now.
  const authority=await staffAuthority(row.user_id);
  if(!authorityAllows(row.client as 'android-management'|'android-support',authority)){
   await getPool().query('UPDATE gymos.staff_device_credentials SET revoked=true WHERE token_hash=$1',[digest]);
   return reply({error:'expired'},401);
  }
  let minted;
  try{minted=await mintStaffSession(row.email);}
  catch(error){if(error instanceof StaffDeviceUnconfigured)return reply({error:'unconfigured'},503);throw error;}
  if(!minted)return reply({error:'unavailable'},503);
  await getPool().query('UPDATE gymos.staff_device_credentials SET last_used_at=now() WHERE token_hash=$1',[digest]);
  return new Response(null,{status:204,headers:{'set-cookie':staffSessionCookieParts(minted.cookieValue).join('; '),'cache-control':'no-store'}});
 }catch{return reply({error:'unavailable'},503);}
}
