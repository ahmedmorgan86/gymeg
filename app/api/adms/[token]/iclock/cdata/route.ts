import {logDeviceRefusal,readPushToken} from '../../../../../lib/device-secrets';
import {acceptablePunches,admsOptions,parseAttlog,punchDirection,punchEventId} from '../../../../../lib/adms';
import {applyDeviceEvents,deviceBranch} from '../../../../../lib/device-server';
import {clubAllows} from '../../../../../lib/plan-features';
const text=(body:string,status=200)=>new Response(body,{status,headers:{'Content-Type':'text/plain','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const guard=(token:string)=>process.env.GYMOS_DEVICE_BRIDGE_ENABLED!=='1'?null:readPushToken(token);
export async function GET(request:Request,{params}:{params:Promise<{token:string}>}){
 try{const id=guard((await params).token);if(!id){logDeviceRefusal('adms-get',request);return text('ERROR',403);}const {branch}=await deviceBranch(id.owner,id.device);if(!branch)return text('ERROR',403);
  return text(admsOptions(new URL(request.url).searchParams.get('SN')??'device'));}catch{return text('ERROR',500);}
}
export async function POST(request:Request,{params}:{params:Promise<{token:string}>}){
 try{
  const id=guard((await params).token);if(!id){logDeviceRefusal('adms-post',request);return text('ERROR',403);}
  const url=new URL(request.url),table=(url.searchParams.get('table')??'').toUpperCase();
  const raw=await request.text();if(raw.length>65536)return text('ERROR',413);
  if(table!=='ATTLOG')return text('OK');
  // The ZKTeco push records attendance like the other webhook, so it checks the plan like the other
  // webhook (app/api/device-events/route.ts). A club on Basic keeps its device history and stops
  // being able to record through it.
  if(!await clubAllows(id.owner,'gates'))return text('ERROR',403);
  const {current,branch}=await deviceBranch(id.owner,id.device);if(!branch)return text('ERROR',403);
  const {ok}=acceptablePunches(parseAttlog(raw),current.state.settings.timezone||'Africa/Cairo',Date.now());
  const r=await applyDeviceEvents(id.owner,id.device,ok.map(p=>({eventId:punchEventId(id.device,p),personId:p.pin,direction:punchDirection(p.status)})));
  if(r.status==='conflict')return text('ERROR',409);
  return text('OK: '+parseAttlog(raw).length);
 }catch{return text('ERROR',500);}
}
