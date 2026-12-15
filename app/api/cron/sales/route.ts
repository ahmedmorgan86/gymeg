import {timingSafeEqual} from 'node:crypto';
import {reply} from '../../../lib/server-workspace';
import {runSalesTick,salesScopeOwner} from '../../../lib/sales-store';
export const dynamic='force-dynamic';
export const maxDuration=60;
/**
 * The cadence tick. GitHub Actions calls this daily (see .github/workflows/sales-cadence.yml); the
 * page also runs it lazily. Idempotent: a second call the same day enqueues nothing new.
 */
async function run(request:Request){
  const presented=(request.headers.get('authorization')??'').replace(/^Bearer /,'');
  const secret=process.env.CRON_SECRET??'';
  const ok=Boolean(secret)&&presented.length===secret.length&&timingSafeEqual(Buffer.from(presented),Buffer.from(secret));
  if(!ok)return reply({error:'forbidden'},403);
  try{
    const owner=await salesScopeOwner();
    if(!owner)return reply({ok:false,reason:'noLine'},200);
    const result=await runSalesTick(owner);
    return reply({ok:true,owner,...result});
  }catch(error){console.error('[sales cron]',error);return reply({ok:false,error:'unavailable'},503);}
}
export async function GET(request:Request){return run(request);}
export async function POST(request:Request){return run(request);}
