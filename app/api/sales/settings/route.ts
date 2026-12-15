import {getChatGPTUser} from '../../../chatgpt-auth';
import {platformAuthority} from '../../../lib/platform-authority';
import {reply,sameOrigin} from '../../../lib/server-workspace';
import {withSalesScope,assertSeed,ensureSeeded,salesScopeOwner} from '../../../lib/sales-store';
export const dynamic='force-dynamic';
export async function POST(request:Request){
  try{
    const user=await getChatGPTUser();if(!user)return reply({error:'auth'},401);
    if(!(await platformAuthority(user)))return reply({error:'forbidden'},403);
    if(!sameOrigin(request))return reply({error:'origin'},403);
    const owner=await salesScopeOwner();
    if(!owner)return reply({error:'salesNoLine'},409);
    const body=await request.json().catch(()=>null) as {enabled?:unknown;dailyCap?:unknown}|null;
    if(!body||typeof body!=='object')return reply({error:'invalid'},400);
    await ensureSeeded(owner);
    if(body.enabled===true){
      // Nothing can be queued without a connected sales line, so enabling without one would be a
      // switch that does nothing while telling him it started.
      const lineConnected=await withSalesScope(owner,async(client)=>{
        const row=(await client.query("SELECT status FROM gymos.whatsapp_provider_connections WHERE owner_id = $1 AND branch = 'sales'",[owner])).rows[0] as {status?:string}|undefined;
        return row?.status==='CONNECTED';
      });
      if(!lineConnected)return reply({error:'salesNoLine'},409);
    }
    if(typeof body.enabled==='boolean'&&body.enabled){
      // Enabling runs the seed assertion first: a hand-seeded row that undercounts what a gym already
      // received would widen the three-message bound, so the desk refuses rather than guess.
      const mismatches=await assertSeed(owner);
      if(mismatches.length)return reply({error:'seedMismatch',contacts:mismatches},409);
    }
    const enabled=typeof body.enabled==='boolean'?body.enabled:null;
    const cap=typeof body.dailyCap==='number'&&Number.isFinite(body.dailyCap)?Math.max(1,Math.min(100,Math.floor(body.dailyCap))):null;
    const settings=await withSalesScope(owner,async(client)=>{
      await client.query(
        `UPDATE gymos_sales.sales_settings
            SET enabled = COALESCE($2, enabled),
                activated_at = CASE WHEN $2 IS TRUE AND activated_at IS NULL THEN now() ELSE activated_at END,
                paused_reason = CASE WHEN $2 IS FALSE THEN 'paused' WHEN $2 IS TRUE THEN '' ELSE paused_reason END,
                daily_cap = COALESCE($3, daily_cap)
          WHERE owner_id = $1
          RETURNING enabled, daily_cap, activated_at`,
        [owner,enabled,cap]);
      return (await client.query('SELECT enabled, daily_cap, activated_at FROM gymos_sales.sales_settings WHERE owner_id = $1',[owner])).rows[0];
    });
    return reply({ok:true,settings});
  }catch(error){console.error('[sales settings]',error);return reply({error:'unavailable'},503);}
}
