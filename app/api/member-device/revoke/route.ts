import {withScope} from '../../../lib/database';
import {reply,sameOrigin} from '../../../lib/server-workspace';
import {memberSessionIdentity} from '../../../lib/member-device';
export const dynamic='force-dynamic';

/** Turn fingerprint sign-in off for every device of this member. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 try{
  const identity=await memberSessionIdentity(request);
  if(!identity)return reply({error:'unauthorized'},401);
  await withScope(identity.owner_id,async c=>{
   await c.query('UPDATE gymos.member_device_credentials SET revoked=true WHERE owner_id=$1 AND member_id=$2 AND NOT revoked',[identity.owner_id,identity.member_id]);
  });
  return reply({ok:true});
 }catch{return reply({error:'unavailable'},503);}
}
