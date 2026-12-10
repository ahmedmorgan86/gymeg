import {getChatGPTUser} from '../../chatgpt-auth';
import {getPool} from '../../lib/database';
import {reply,sameOrigin} from '../../lib/server-workspace';
export const dynamic='force-dynamic';

/**
 * The devices this person has enrolled for fingerprint sign-in, newest first.
 *
 * Read by the account menu so a lost or replaced phone can be revoked without
 * touching the others. `deviceId` is the public half; the token never appears.
 */
export async function GET(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 try{
  const user=await getChatGPTUser();
  if(!user)return reply({error:'unauthorized'},401);
  const rows=(await getPool().query(
   'SELECT device_id,client,label,created_at,last_used_at,expires_at FROM gymos.staff_device_credentials WHERE user_id=$1 AND NOT revoked AND expires_at>now() ORDER BY created_at DESC LIMIT 20',
   [user.userId],
  )).rows as Array<{device_id:string;client:string;label:string|null;created_at:Date;last_used_at:Date|null;expires_at:Date}>;
  return reply({devices:rows.map(row=>({
   deviceId:row.device_id,
   client:row.client,
   label:row.label??'',
   createdAt:new Date(row.created_at).toISOString(),
   lastUsedAt:row.last_used_at?new Date(row.last_used_at).toISOString():null,
   expiresAt:new Date(row.expires_at).toISOString(),
  }))});
 }catch{return reply({error:'unavailable'},503);}
}
