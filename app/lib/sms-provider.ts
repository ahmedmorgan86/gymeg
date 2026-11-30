import {z} from 'zod';
const base={dailyLimit:z.number().int().min(1).max(1000).default(50),owner:z.string().min(1),branch:z.string().min(1)};
const twilio=z.object({provider:z.literal('twilio'),...base,account:z.string().regex(/^AC[a-fA-F0-9]{32}$/),token:z.string().min(16).max(200),from:z.string().regex(/^(\+[1-9]\d{7,14}|[A-Za-z][A-Za-z0-9]{0,10})$/)}).strict();
// SendPulse: API ID + secret from Settings > API, sender is an alphanumeric name (max 11). Egypt route defaults to international because it needs no registered sender ID.
const sendpulse=z.object({provider:z.literal('sendpulse'),...base,clientId:z.string().regex(/^[A-Za-z0-9]{16,64}$/),clientSecret:z.string().regex(/^[A-Za-z0-9]{16,64}$/),from:z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,10}$/),route:z.enum(['international','national']).default('international')}).strict();
// SMSGate (free, open source): the club's own Android phone and SIM send the SMS through the public cloud API. Cost is only the SIM's own SMS price.
const smsgate=z.object({provider:z.literal('smsgate'),...base,username:z.string().regex(/^[A-Za-z0-9_.-]{3,64}$/),password:z.string().regex(/^[\x21-\x7e]{6,100}$/),deviceId:z.string().regex(/^[A-Za-z0-9_-]{6,64}$/).optional(),simNumber:z.number().int().min(1).max(3).optional()}).strict();
const connection=z.preprocess(v=>v&&typeof v==='object'&&!Array.isArray(v)&&!('provider' in v)?{...(v as object),provider:'twilio'}:v,z.discriminatedUnion('provider',[twilio,sendpulse,smsgate]));
export function smsConnection(owner:string,branch:string,raw:string){const rows=z.array(connection).max(1000).parse(JSON.parse(raw));const matches=rows.filter(x=>x.owner===owner&&x.branch===branch);if(matches.length!==1)throw Error('notConfigured');return matches[0];}
export type SmsConnection=z.infer<typeof connection>;
export async function submitSms(c:SmsConnection,to:string,text:string,transport:typeof fetch=fetch){
 if(!/^\+[1-9]\d{7,14}$/.test(to)||!text||text.length>480)throw Error('invalid');
 if(c.provider==='sendpulse')return submitSendPulse(c,to,text,transport);
 if(c.provider==='smsgate')return submitSmsGate(c,to,text,transport);
 const response=await transport(`https://api.twilio.com/2010-04-01/Accounts/${c.account}/Messages.json`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Basic '+Buffer.from(c.account+':'+c.token).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:to,From:c.from,Body:text})});
 if(!response.ok)throw Error('providerRejected');const data=await response.json();if(typeof data.sid!=='string'||!/^SM[a-fA-F0-9]{32}$/.test(data.sid))throw Error('providerUnknown');return{providerId:data.sid,status:'submitted' as const};
}

async function submitSendPulse(c:Extract<SmsConnection,{provider:'sendpulse'}>,to:string,text:string,transport:typeof fetch){
 const tokenResponse=await transport('https://api.sendpulse.com/oauth/access_token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json'},body:JSON.stringify({grant_type:'client_credentials',client_id:c.clientId,client_secret:c.clientSecret})});
 if(!tokenResponse.ok)throw Error('providerRejected');const token=(await tokenResponse.json()).access_token;if(typeof token!=='string'||token.length<8)throw Error('providerRejected');
 const country=to.startsWith('+20')?'EG':null;
 const response=await transport('https://api.sendpulse.com/sms/send',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sender:c.from,phones:[to.slice(1)],body:text,...(country?{route:{[country]:c.route}}:{}),emulate:false})});
 if(!response.ok)throw Error('providerRejected');const data=await response.json();
 if(data.result!==true||!Number.isSafeInteger(data.campaign_id)||data.counters?.sends!==1)throw Error('providerUnknown');
 return{providerId:'sp-'+data.campaign_id,status:'submitted' as const};
}

async function submitSmsGate(c:Extract<SmsConnection,{provider:'smsgate'}>,to:string,text:string,transport:typeof fetch){
 const response=await transport('https://api.sms-gate.app/3rdparty/v1/messages',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Basic '+Buffer.from(c.username+':'+c.password).toString('base64'),'Content-Type':'application/json'},body:JSON.stringify({textMessage:{text},phoneNumbers:[to],...(c.deviceId?{deviceId:c.deviceId}:{}),...(c.simNumber?{simNumber:c.simNumber}:{}),ttl:3600})});
 if(!response.ok)throw Error('providerRejected');const data=await response.json();
 // Accepted by the gateway means queued for the phone, not delivered: status stays "submitted".
 if(typeof data.id!=='string'||!/^[A-Za-z0-9_-]{6,64}$/.test(data.id))throw Error('providerUnknown');
 return{providerId:'sg-'+data.id,status:'submitted' as const};
}
