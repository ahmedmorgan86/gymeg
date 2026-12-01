import {createHmac,timingSafeEqual} from 'node:crypto';
import {secretsKey} from './sms-secrets.ts';
/** Per-device credentials are derived from the server secret key, so nothing extra is stored and a stored copy cannot leak. */
const b64=(s:string)=>Buffer.from(s,'utf8').toString('base64url');
export const clubRef=(owner:string)=>b64(owner);
export function readClubRef(ref:string){if(!/^[A-Za-z0-9_-]{1,400}$/.test(ref))return null;try{const v=Buffer.from(ref,'base64url').toString('utf8');return v&&b64(v)===ref?v:null;}catch{return null;}}
const mac=(key:Buffer,label:string,owner:string,device:string)=>createHmac('sha256',key).update(JSON.stringify([label,owner,device])).digest('hex');
/** HMAC secret for the signed webhook (64 hex chars). */
export const webhookSecret=(key:Buffer,owner:string,device:string)=>mac(key,'gymos-device-webhook-v1',owner,device);
/** Token placed in the URL path for push devices that cannot sign requests. */
export const pushToken=(key:Buffer,owner:string,device:string)=>clubRef(owner)+'.'+device+'.'+mac(key,'gymos-device-push-v1',owner,device).slice(0,40);
export function readPushToken(token:string,key=secretsKey()){
 if(!key)return null;const p=token.split('.');if(p.length!==3||!/^[A-Za-z0-9-]{1,100}$/.test(p[1])||!/^[a-f0-9]{40}$/.test(p[2]))return null;
 const owner=readClubRef(p[0]);if(!owner)return null;const want=Buffer.from(mac(key,'gymos-device-push-v1',owner,p[1]).slice(0,40));
 return timingSafeEqual(want,Buffer.from(p[2]))?{owner,device:p[1]}:null;
}
/** One log line per refused device or webhook request. Never includes the token, signature or body. */
export function logDeviceRefusal(kind:string,request:Request){try{console.warn(JSON.stringify({evt:'device_refused',kind,ip:request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()??'',ua:(request.headers.get('user-agent')??'').slice(0,80)}));}catch{}}
