import {z} from 'zod';
import {readSpaceForWrite,reply} from '../../lib/server-workspace';
import {persistSpace} from '../../lib/entity-store';
import {keepOrQueueDevice} from '../../lib/workspace-write';
import {ingestDeviceEvent,verifyDeviceSignature} from '../../lib/device-bridge';
import {tryDeviceSlice} from '../../lib/device-event-slice';
import {sliceBackend} from '../../lib/workspace-reads';
import {secretsKey} from '../../lib/sms-secrets';
import {clubAllows} from '../../lib/plan-features';
import {logDeviceRefusal,readClubRef,webhookSecret} from '../../lib/device-secrets';
import {deviceBranch} from '../../lib/device-server';
const bridges=z.array(z.object({device:z.string().min(1).max(150),owner:z.string().min(1).max(250),branch:z.string().min(1).max(250),secret:z.string().min(32).max(200)}).strict()).max(1000);
export async function POST(request:Request){
 try{
  if(process.env.GYMOS_DEVICE_BRIDGE_ENABLED!=='1')return reply({error:'notConfigured'},503);
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
  const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>2048)return reply({error:'limit'},413);
  const config=bridges.parse(JSON.parse(process.env.GYMOS_DEVICE_BRIDGES??'[]')),device=request.headers.get('x-gymos-device');
  if(new Set(config.map(c=>c.device)).size!==config.length)throw Error('invalid config');
  let binding=config.find(c=>c.device===device);
  const clubHeader=request.headers.get('x-gymos-club'),key=secretsKey();
  if(!binding&&device&&clubHeader&&key&&/^[A-Za-z0-9-]{1,100}$/.test(device)){const owner=readClubRef(clubHeader);if(owner){const secret=webhookSecret(key,owner,device);if(verifyDeviceSignature(raw,request.headers.get('x-gymos-timestamp')??'',request.headers.get('x-gymos-signature')??'',secret)){const found=await deviceBranch(owner,device);if(found.branch)binding={device,owner,branch:found.branch,secret};}}}
  if(!binding||!verifyDeviceSignature(raw,request.headers.get('x-gymos-timestamp')??'',request.headers.get('x-gymos-signature')??'',binding.secret)){logDeviceRefusal('webhook',request);return reply({error:'unauthorized'},401);}
  if(!await clubAllows(binding.owner,'gates'))return reply({error:'featureUnavailable'},403);
  if(process.env.GYMOS_DEVICE_EVENT_READS==='1'){const duplicate=await tryDeviceSlice(sliceBackend(),{owner:binding.owner,branch:binding.branch,device:binding.device,input:JSON.parse(raw),now:new Date().toISOString(),newId:()=>crypto.randomUUID()});if(duplicate!==null)return reply({ok:true,duplicate});}
  const eventAt=new Date().toISOString();
  const current=await readSpaceForWrite(binding.owner),result=ingestDeviceEvent(current.state,binding.branch,binding.device,JSON.parse(raw),eventAt,()=>crypto.randomUUID());
  if(result.duplicate)return reply({ok:true,duplicate:true});
  // A punch the primary cannot take is kept for replay at the time it happened; the ingest
  // ignores it if it already landed, so a replay is safe.
  const outcome=await keepOrQueueDevice({owner:binding.owner,branch:binding.branch,device:binding.device,at:eventAt,input:JSON.parse(raw)},()=>persistSpace(binding.owner,current,result.state));
  if('refused' in outcome)return reply({error:'unavailable'},503);
  if('queued' in outcome)return reply({ok:true,queued:true},202);
  if(!outcome.written)return reply({error:'conflict'},409);
  return reply({ok:true,duplicate:false});
 }catch{return reply({error:'eventRejected'},400);}
}
