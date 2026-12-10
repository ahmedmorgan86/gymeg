import {randomBytes} from 'node:crypto';
import {withScope} from '../../../lib/database';
import {readSpaceSlice,reply,sameOrigin} from '../../../lib/server-workspace';
import {memberCodeHash} from '../../../lib/member-code';
import {memberSessionIdentity} from '../../../lib/member-device';
export const dynamic='force-dynamic';

/**
 * Enroll this device for fingerprint sign-in.
 *
 * Called by the app right after a phone + PIN sign-in, while the member session
 * cookie is present. The token it returns is stored by the app behind an Android
 * Keystore key that needs a biometric to use, and only its sha256 is kept here.
 */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 try{
  const identity=await memberSessionIdentity(request);
  if(!identity)return reply({error:'unauthorized'},401);
  const {state}=await readSpaceSlice(identity.owner_id,{collections:['members'],ids:[identity.member_id]});
  const member=state.members.find(m=>m.id===identity.member_id&&!m.demo&&!m.archived);
  if(!member)return reply({error:'unauthorized'},401);
  const token=randomBytes(32).toString('hex'),digest=memberCodeHash(token);
  await withScope(identity.owner_id,async c=>{
   // A credential only ever signs in the version it enrolled against, so anything
   // stale is worthless: drop it instead of letting rows pile up per device.
   await c.query('DELETE FROM gymos.member_device_credentials WHERE owner_id=$1 AND member_id=$2 AND (revoked OR version<>$3)',[identity.owner_id,identity.member_id,identity.version]);
   await c.query("INSERT INTO gymos.member_device_credentials(owner_id,member_id,token_hash,branch,version,label) VALUES($1,$2,$3,$4,$5,'android') ON CONFLICT(token_hash) DO NOTHING",[identity.owner_id,identity.member_id,digest,member.branch,identity.version]);
  });
  return reply({deviceToken:token,expiresAt:new Date(Date.now()+180*86400000).toISOString(),memberName:member.name});
 }catch{return reply({error:'unavailable'},503);}
}
