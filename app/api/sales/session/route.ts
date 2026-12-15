import {getChatGPTUser} from '../../../chatgpt-auth';
import {platformAuthority} from '../../../lib/platform-authority';
import {reply,sameOrigin} from '../../../lib/server-workspace';
import {getPool} from '../../../lib/database';
import {deriveWppSessionId,wakeWppWorker} from '../../../lib/wppconnect';
import {SALES_BRANCH,ensureSeeded,salesScopeOwner} from '../../../lib/sales-store';
export const dynamic='force-dynamic';
export async function POST(request:Request){
  try{
    const user=await getChatGPTUser();if(!user)return reply({error:'auth'},401);
    if(!(await platformAuthority(user)))return reply({error:'forbidden'},403);
    if(!sameOrigin(request))return reply({error:'origin'},403);
    const owner=await salesScopeOwner();
    if(!owner)return reply({error:'salesNoLine'},409);
    const body=await request.json().catch(()=>null) as {action?:unknown;phone?:unknown}|null;
    const action=String(body?.action??'');
    if(action!=='connect'&&action!=='disconnect')return reply({error:'invalid'},400);
    await ensureSeeded(owner);
    const sessionId=deriveWppSessionId(owner,SALES_BRANCH);
    const phone=typeof body?.phone==='string'?body.phone.replace(/[^0-9+]/g,'').slice(0,20):null;
    await getPool().query(
      `INSERT INTO gymos.whatsapp_provider_connections(owner_id,branch,provider,session_id,status,desired_action,pairing_phone,updated_at)
       VALUES($1,$2,'wppconnect',$3,'DISCONNECTED',$4,$5,now())
       ON CONFLICT (owner_id,branch) DO UPDATE
         SET desired_action = $4,
             pairing_phone = COALESCE($5, gymos.whatsapp_provider_connections.pairing_phone),
             updated_at = now()`,
      [owner,SALES_BRANCH,sessionId,action==='connect'?'connect':'disconnect',action==='connect'?phone:null]);
    wakeWppWorker(`sales-${action}`);
    return reply({ok:true,action,sessionId});
  }catch(error){console.error('[sales session]',error);return reply({error:'unavailable'},503);}
}
