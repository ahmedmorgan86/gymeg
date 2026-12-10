import {randomBytes} from 'node:crypto';
import {getPool,withScope} from '../../../lib/database';
import {readSpaceSlice,reply,sameOrigin,requestClientIp} from '../../../lib/server-workspace';
import {memberCodeHash,memberCookie} from '../../../lib/member-code';
import {memberAttemptOverLimit} from '../../../lib/member-device';
export const dynamic='force-dynamic';

/**
 * Trade a device credential for an ordinary member session.
 *
 * The app prompts for a biometric, decrypts the stored token, and posts it here;
 * the answer is the same 7-day `gymos_member` cookie the phone + PIN flow sets,
 * so nothing downstream needs to know how the member signed in. The token itself
 * never reaches the page.
 */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
 try{
  const raw=await request.text();
  if(raw.length>512)return reply({error:'invalid'},413);
  const body=JSON.parse(raw) as {deviceToken?:unknown};
  const token=typeof body.deviceToken==='string'&&/^[a-f0-9]{64}$/.test(body.deviceToken)?body.deviceToken:null;
  if(!token)return reply({error:'expired'},401);
  const digest=memberCodeHash(token),ip=requestClientIp(request);
  const client=await getPool().connect();
  let identity:{owner_id:string;member_id:string;branch:string;version:number}|undefined;
  try{
   await client.query('BEGIN');
   const blocked=await memberAttemptOverLimit(client,memberCodeHash('device-ip:'+ip),20)||await memberAttemptOverLimit(client,memberCodeHash('device:'+digest),5);
   if(blocked){await client.query('ROLLBACK');const r=reply({error:'rateLimit'},429);r.headers.set('Retry-After','900');return r;}
   identity=(await client.query('SELECT owner_id,member_id,branch,version FROM gymos.member_device_login($1)',[digest])).rows[0];
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  if(!identity)return reply({error:'expired'},401);
  const {state}=await readSpaceSlice(identity.owner_id,{collections:['members'],ids:[identity.member_id],branches:[identity.branch]});
  if(!state.members.some(m=>m.id===identity!.member_id&&m.branch===identity!.branch&&!m.demo&&!m.archived))return reply({error:'expired'},401);
  const session=randomBytes(32).toString('hex');
  await withScope(identity.owner_id,async c=>{
   await c.query('DELETE FROM gymos.member_code_sessions WHERE owner_id=$1 AND expires_at<now()',[identity!.owner_id]);
   await c.query("INSERT INTO gymos.member_code_sessions(session_hash,owner_id,member_id,version,expires_at) VALUES($1,$2,$3,$4,now()+interval '7 days')",[memberCodeHash(session),identity!.owner_id,identity!.member_id,identity!.version]);
   await c.query('UPDATE gymos.member_device_credentials SET last_used_at=now() WHERE token_hash=$1',[digest]);
  });
  const r=reply({ok:true});
  r.headers.append('Set-Cookie',`${memberCookie}=${session}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7*86400}`);
  return r;
 }catch{return reply({error:'unavailable'},503);}
}
