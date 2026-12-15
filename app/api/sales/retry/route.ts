import {getChatGPTUser} from '../../../chatgpt-auth';
import {platformAuthority} from '../../../lib/platform-authority';
import {reply,sameOrigin} from '../../../lib/server-workspace';
import {withSalesScope,salesScopeOwner} from '../../../lib/sales-store';
export const dynamic='force-dynamic';
/**
 * One manual retry, one row, and only for a message whose delivery is genuinely unknown or failed.
 * It reuses the same outbox row and the same position: it can never create a fourth message, and it
 * never touches a row that was reported sent.
 */
export async function POST(request:Request){
  try{
    const user=await getChatGPTUser();if(!user)return reply({error:'auth'},401);
    if(!(await platformAuthority(user)))return reply({error:'forbidden'},403);
    if(!sameOrigin(request))return reply({error:'origin'},403);
    const owner=await salesScopeOwner();
    if(!owner)return reply({error:'salesNoLine'},409);
    const body=await request.json().catch(()=>null) as {contactId?:unknown;position?:unknown}|null;
    const contactId=String(body?.contactId??'');const position=Number(body?.position??0);
    if(!contactId||![1,2,3].includes(position))return reply({error:'invalid'},400);
    const result=await withSalesScope(owner,async(client)=>{
      const row=await client.query(
        `UPDATE gymos.whatsapp_outbox o
            SET status = 'pending', scheduled_at = now(), error = NULL, error_code = NULL, updated_at = now()
           FROM gymos_sales.sales_sends s
          WHERE o.owner_id = $1 AND o.branch = 'sales' AND o.id = s.outbox_id
            AND s.owner_id = $1 AND s.contact_id = $2 AND s.position = $3
            AND o.status IN ('unknown','failed')
          RETURNING o.id`,
        [owner,contactId,position]);
      return row.rows[0]?.id??null;
    });
    if(!result)return reply({error:'notRetryable'},409);
    return reply({ok:true,outboxId:result});
  }catch(error){console.error('[sales retry]',error);return reply({error:'unavailable'},503);}
}
