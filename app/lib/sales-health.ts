import {timingSafeEqual} from 'node:crypto';
import {reply} from './server-workspace';
import {withSalesScope,salesScopeOwner} from './sales-store';

/**
 * The sales desk's health read, kept out of the route files so it can be served from two paths.
 *
 * It lives under /api/cron/ because whatever sits in front of gymeg.com passes the Authorization
 * header to the cron paths and not to /api/sales/*, so the same check returned 200 from the Vercel
 * origin and 403 through the site. /api/sales/health stays as a second door at no cost.
 */
export async function salesHealth(request:Request){
  const presented=(request.headers.get('authorization')??'').replace(/^Bearer /,'');
  const secret=process.env.CRON_SECRET??'';
  const ok=Boolean(secret)&&presented.length===secret.length&&timingSafeEqual(Buffer.from(presented),Buffer.from(secret));
  if(!ok)return reply({error:'forbidden'},403);
  try{
    const owner=await salesScopeOwner();
    if(!owner)return reply({ok:false,reason:'noLine'},200);
    const data=await withSalesScope(owner,async(client)=>{
      const session=(await client.query(
        "SELECT status, connected_phone, last_connected_at, last_error FROM gymos.whatsapp_provider_connections WHERE owner_id = $1 AND branch = 'sales'",[owner])).rows[0]??null;
      const settings=(await client.query('SELECT enabled, daily_cap, last_tick_at FROM gymos_sales.sales_settings WHERE owner_id = $1',[owner])).rows[0]??null;
      const states=(await client.query('SELECT state, count(*)::int AS n FROM gymos_sales.sales_contacts WHERE owner_id = $1 GROUP BY state',[owner])).rows;
      const sends=(await client.query(
        `SELECT s.position, COALESCE(o.status,'seeded') AS status, count(*)::int AS n
           FROM gymos_sales.sales_sends s LEFT JOIN gymos.whatsapp_outbox o ON o.owner_id = s.owner_id AND o.id = s.outbox_id
          WHERE s.owner_id = $1 GROUP BY 1,2 ORDER BY 1,2`,[owner])).rows;
      const unconfirmed=(await client.query(
        "SELECT count(*)::int AS n FROM gymos.whatsapp_outbox WHERE owner_id = $1 AND branch = 'sales' AND status IN ('unknown','failed')",[owner])).rows[0]?.n??0;
      const today=(await client.query(
        `SELECT count(*)::int AS n FROM gymos.whatsapp_outbox
          WHERE owner_id = $1 AND branch = 'sales'
            AND (scheduled_at AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date`,[owner])).rows[0]?.n??0;
      const lastInbound=(await client.query('SELECT max(last_message_at) AS at FROM gymos_sales.sales_leads WHERE owner_id = $1',[owner])).rows[0]?.at??null;
      const ignored=(await client.query(
        "SELECT COALESCE(sum(ignored),0)::int AS n FROM gymos_sales.sales_ignored WHERE owner_id = $1 AND day >= (now() AT TIME ZONE 'Africa/Cairo')::date - 6",[owner])).rows[0]?.n??0;
      return {session,settings,states,sends,unconfirmed,scheduledToday:today,lastInbound,ignoredWeek:ignored};
    });
    return reply({ok:true,owner,...data,checked_at:new Date().toISOString()});
  }catch{
    return reply({ok:false,error:'unavailable'},503);
  }
}
