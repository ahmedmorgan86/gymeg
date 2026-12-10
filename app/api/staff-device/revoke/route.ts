import {getChatGPTUser} from '../../../chatgpt-auth';
import {getPool} from '../../../lib/database';
import {reply,sameOrigin} from '../../../lib/server-workspace';
export const dynamic='force-dynamic';

/**
 * Turn fingerprint sign-in off.
 *
 * Two shapes, both signed-in: `{deviceId}` revokes one enrolled device, and
 * `{all:true}` is the "sign out everywhere" switch, which bumps the user's
 * credential epoch so every device stops working at once even if a row is
 * mid-flight.
 */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 try{
  const user=await getChatGPTUser();
  if(!user)return reply({error:'unauthorized'},401);
  const raw=await request.text();
  if(raw.length>512)return reply({error:'invalid'},413);
  let body:{deviceId?:unknown;all?:unknown};
  try{body=JSON.parse(raw||'{}') as {deviceId?:unknown;all?:unknown};}catch{return reply({error:'invalid'},400);}
  const pool=getPool();
  if(body.all===true){
   const bumped=await pool.query('SELECT gymos.staff_device_sign_out_everywhere($1) AS version',[user.userId]);
   return reply({ok:true,version:Number((bumped.rows[0] as {version?:unknown}|undefined)?.version??0)});
  }
  const deviceId=typeof body.deviceId==='string'&&/^[a-f0-9]{8,64}$/.test(body.deviceId)?body.deviceId:null;
  if(!deviceId)return reply({error:'invalid'},400);
  const result=await pool.query('UPDATE gymos.staff_device_credentials SET revoked=true WHERE user_id=$1 AND device_id=$2 AND NOT revoked',[user.userId,deviceId]);
  return reply({ok:true,revoked:result.rowCount??0});
 }catch{return reply({error:'unavailable'},503);}
}
