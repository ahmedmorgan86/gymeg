import {z} from 'zod';
import {context,reply,sameOrigin} from '../../../lib/server-workspace';
import {assertRequestTenant} from '../../../lib/request-tenant';
import {helperDevices,mintHelperToken,registerHelperDevice,revokeHelperDevice} from '../../../lib/helper-notifications';
import {isFirestorePersistence} from '../../../lib/firestore-db';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const bodySchema=z.union([
 z.object({action:z.literal('pair'),name:z.string().max(120).optional()}).strict(),
 z.object({action:z.literal('revoke'),deviceId:z.string().min(6).max(40)}).strict(),
]);

async function owner(request:Request){
 const ctx=await context();
 if(!ctx||!['owner','manager'].includes(ctx.role))throw Error('forbidden');
 assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));
 return ctx;
}

/** Lists the paired PCs for this club, so the owner can see them and revoke one. */
export async function GET(request:Request){
 try{
  const ctx=await owner(request);
  if(isFirestorePersistence())return reply({devices:[],supported:false});
  return reply({devices:await helperDevices(ctx.owner),supported:true});
 }catch{return reply({error:'forbidden'},403);}
}

/** Pairs one PC. The token is returned once and never again; the server keeps only its hash. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
 try{
  const raw=await request.text();if(raw.length>2000)return reply({error:'limit'},413);
  const body=bodySchema.parse(JSON.parse(raw));
  const ctx=await owner(request);
  if(isFirestorePersistence())return reply({error:'notSupported'},503);
  if(body.action==='revoke'){await revokeHelperDevice(ctx.owner,body.deviceId);return reply({ok:true,devices:await helperDevices(ctx.owner)});}
  const minted=mintHelperToken(ctx.owner);
  await registerHelperDevice(ctx.owner,minted.deviceId,minted.secret,body.name??'Windows');
  return reply({ok:true,deviceId:minted.deviceId,token:minted.token});
 }catch(e){
  if(e instanceof z.ZodError||e instanceof SyntaxError)return reply({error:'invalid'},400);
  return reply({error:'forbidden'},403);
 }
}
