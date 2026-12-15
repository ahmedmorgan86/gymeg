import {getChatGPTUser} from '../../chatgpt-auth';
import {platformAuthority} from '../../lib/platform-authority';
import {reply} from '../../lib/server-workspace';
import {ensureSeeded,readDesk,runSalesTick,salesScopeOwner} from '../../lib/sales-store';
export const dynamic='force-dynamic';
const LAZY_TICK_MS=30*60*1000;
export async function GET(){
  try{
    const user=await getChatGPTUser();if(!user)return reply({error:'auth'},401);
    if(!(await platformAuthority(user)))return reply({error:'forbidden'},403);
    const owner=await salesScopeOwner();
    if(!owner)return reply({error:'salesNoLine'},409);
    await ensureSeeded(owner);
    const desk=await readDesk(owner);
    const last=desk.settings?.last_tick_at?new Date(desk.settings.last_tick_at).getTime():0;
    let tick:unknown=null;
    if(Date.now()-last>LAZY_TICK_MS)tick=await runSalesTick(owner).catch(()=>null);
    return reply({...desk,tick});
  }catch(error){console.error('[sales read]',error);return reply({error:'unavailable'},503);}
}
