import {reply} from '../../../lib/server-workspace';
import {claimHelperAlerts,readHelperToken,verifyHelperDevice} from '../../../lib/helper-notifications';
import {isFirestorePersistence} from '../../../lib/firestore-db';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=30;

/** Long-poll for the paired PC. Returns the undelivered alerts, or an empty list when the wait runs out. */
export async function GET(request:Request){
 const authorization=request.headers.get('authorization')??'';
 const match=/^Bearer ([A-Za-z0-9_.-]{20,500})$/.exec(authorization);
 if(!match)return reply({error:'unauthorized'},401);
 const token=readHelperToken(match[1]);
 if(!token)return reply({error:'unauthorized'},401);
 if(isFirestorePersistence())return reply({error:'notSupported'},503);
 if(!await verifyHelperDevice(token))return reply({error:'unauthorized'},401);
 const waitSeconds=Math.min(20,Math.max(0,Number(new URL(request.url).searchParams.get('wait')??'20')||0));
 const deadline=Date.now()+waitSeconds*1000;
 for(;;){
  const alerts=await claimHelperAlerts(token.owner);
  if(alerts.length||Date.now()>=deadline)return reply({alerts});
  await new Promise(done=>setTimeout(done,2000));
 }
}
