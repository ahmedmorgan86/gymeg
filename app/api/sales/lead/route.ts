import {getChatGPTUser} from '../../../chatgpt-auth';
import {platformAuthority} from '../../../lib/platform-authority';
import {reply,sameOrigin} from '../../../lib/server-workspace';
import {withSalesScope,salesScopeOwner} from '../../../lib/sales-store';
export const dynamic='force-dynamic';
const STATES=new Set(['new','replied','interested','not_interested','signed_up']);
export async function POST(request:Request){
  try{
    const user=await getChatGPTUser();if(!user)return reply({error:'auth'},401);
    if(!(await platformAuthority(user)))return reply({error:'forbidden'},403);
    if(!sameOrigin(request))return reply({error:'origin'},403);
    const owner=await salesScopeOwner();
    if(!owner)return reply({error:'salesNoLine'},409);
    const body=await request.json().catch(()=>null) as {leadId?:unknown;status?:unknown}|null;
    const leadId=String(body?.leadId??'');const status=String(body?.status??'');
    if(!leadId||!STATES.has(status))return reply({error:'invalid'},400);
    const changed=await withSalesScope(owner,async(client)=>{
      const r=await client.query('UPDATE gymos_sales.sales_leads SET status = $3 WHERE owner_id = $1 AND id = $2 RETURNING id',[owner,leadId,status]);
      if(!r.rowCount)return false;
      if(status==='signed_up'||status==='not_interested'){
        await client.query(
          "UPDATE gymos_sales.sales_contacts c SET state = CASE WHEN $3 = 'signed_up' THEN 'signed_up' ELSE 'declined' END FROM gymos_sales.sales_leads l WHERE l.owner_id = $1 AND l.id = $2 AND c.owner_id = l.owner_id AND c.id = l.contact_id",
          [owner,leadId,status]);
      }
      return true;
    });
    if(!changed)return reply({error:'notFound'},404);
    return reply({ok:true});
  }catch(error){console.error('[sales lead]',error);return reply({error:'unavailable'},503);}
}
