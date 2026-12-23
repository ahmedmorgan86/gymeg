import {context,reply,readSpaceMeta} from '../../lib/server-workspace';
import {assertRequestTenant} from '../../lib/request-tenant';
import {secretsKey} from '../../lib/sms-secrets';
import {clubRef,pushToken,webhookSecret} from '../../lib/device-secrets';
/** Connection details of one registered device, for club owners and managers of its branch. Derived on demand, never stored. */
export async function GET(request:Request){
 try{
  const ctx=await context();if(!ctx)return reply({error:'auth'},401);if(!['owner','manager'].includes(ctx.role))return reply({error:'forbidden'},403);
  assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));
  const key=secretsKey();if(!key)return reply({error:'notConfigured'},503);
  const device=new URL(request.url).searchParams.get('device')??'';if(!/^[A-Za-z0-9-]{1,100}$/.test(device))return reply({error:'invalid'},400);
  const d=(await readSpaceMeta(ctx.owner)).state.engagement?.devices.find(x=>x.id===device);
  if(!d||(ctx.branches&&!ctx.branches.includes(d.branch)))return reply({error:'notFound'},404);
  return reply({club:clubRef(ctx.owner),device,secret:webhookSecret(key,ctx.owner,device),pushPath:'/api/adms/'+pushToken(key,ctx.owner,device),enabled:d.enabled,bridgeEnabled:process.env.GYMOS_DEVICE_BRIDGE_ENABLED==='1'});
 }catch{return reply({error:'unavailable'},503);}
}
