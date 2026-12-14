import {cronAuthorized} from '../../../lib/cron-auth.ts';
import {drainWriteQueue,failoverEnabled,failoverStatus,getMirrorPool,notePrimaryFailure,notePrimarySuccess} from '../../../lib/failover.ts';
import {getPool} from '../../../lib/database.ts';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const reply=(body:unknown,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});

/**
 * What the failover path is doing right now, and the switch that replays the queue.
 *
 * Operational only: mode, queue depth, the last connection error and how many units the
 * drain applied. No club data and no connection strings, so it is safe to read from a
 * monitoring check. Both verbs need the cron secret, the same one the scheduled routes use.
 */
export async function GET(request:Request){
  if(!(await cronAuthorized(request)))return reply({error:'auth'},401);
  const status=await failoverStatus();
  return reply({...status,configured:failoverEnabled()},200);
}

/**
 * Replay the queue by hand. The recovery probe drains automatically; this exists so an
 * operator can finish a drain the probe stopped, and so the failover test can drive it
 * without waiting for a request to touch the primary first.
 */
export async function POST(request:Request){
  if(!(await cronAuthorized(request)))return reply({error:'auth'},401);
  if(!failoverEnabled())return reply({error:'notConfigured'},409);
  try{
    // Prove the primary is back before replaying anything into it.
    await getPool().query('SELECT 1');
    notePrimarySuccess();
  }catch(error){
    notePrimaryFailure(error);
    return reply({error:'primaryUnavailable'},503);
  }
  try{
    const report=await drainWriteQueue(getPool(),getMirrorPool());
    return reply(report,200);
  }catch(error){
    return reply({error:'drainFailed',message:error instanceof Error?error.message:'failed'},503);
  }
}
