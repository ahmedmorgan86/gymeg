import {z} from 'zod';
const base={dailyLimit:z.number().int().min(1).max(1000).default(50),owner:z.string().min(1),branch:z.string().min(1)};
const twilio=z.object({provider:z.literal('twilio'),...base,account:z.string().regex(/^AC[a-fA-F0-9]{32}$/),token:z.string().min(16).max(200),from:z.string().regex(/^(\+[1-9]\d{7,14}|[A-Za-z][A-Za-z0-9]{0,10})$/)}).strict();
// SMSGate (free, open source): the club's own Android phone and SIM send the SMS through the public cloud API. Cost is only the SIM's own SMS price.
const smsgate=z.object({provider:z.literal('smsgate'),...base,username:z.string().regex(/^[A-Za-z0-9_.-]{3,64}$/),password:z.string().regex(/^[\x21-\x7e]{6,100}$/),deviceId:z.string().regex(/^[A-Za-z0-9_-]{6,64}$/).optional(),simNumber:z.number().int().min(1).max(3).optional()}).strict();
const connection=z.preprocess(v=>v&&typeof v==='object'&&!Array.isArray(v)&&!('provider' in v)?{...(v as object),provider:'twilio'}:v,z.discriminatedUnion('provider',[twilio,smsgate]));
export function smsConnection(owner:string,branch:string,raw:string){const rows=z.array(connection).max(1000).parse(JSON.parse(raw));const matches=rows.filter(x=>x.owner===owner&&x.branch===branch);if(matches.length!==1)throw Error('notConfigured');return matches[0];}
export type SmsConnection=z.infer<typeof connection>;
export async function submitSms(c:SmsConnection,to:string,text:string,transport:typeof fetch=fetch){
 if(!/^\+[1-9]\d{7,14}$/.test(to)||!text||text.length>480)throw Error('invalid');
 if(c.provider==='smsgate')return submitSmsGate(c,to,text,transport);
 const response=await transport(`https://api.twilio.com/2010-04-01/Accounts/${c.account}/Messages.json`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Basic '+Buffer.from(c.account+':'+c.token).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:to,From:c.from,Body:text})});
 if(!response.ok)throw Error('providerRejected');const data=await response.json();if(typeof data.sid!=='string'||!/^SM[a-fA-F0-9]{32}$/.test(data.sid))throw Error('providerUnknown');return{providerId:data.sid,status:'submitted' as const};
}

async function submitSmsGate(c:Extract<SmsConnection,{provider:'smsgate'}>,to:string,text:string,transport:typeof fetch){
 const response=await transport('https://api.sms-gate.app/3rdparty/v1/messages',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Basic '+Buffer.from(c.username+':'+c.password).toString('base64'),'Content-Type':'application/json'},body:JSON.stringify({textMessage:{text},phoneNumbers:[to],...(c.deviceId?{deviceId:c.deviceId}:{}),...(c.simNumber?{simNumber:c.simNumber}:{}),ttl:3600})});
 if(!response.ok)throw Error('providerRejected');const data=await response.json();
 // Accepted by the gateway means queued for the phone, not delivered: status stays "submitted".
 if(typeof data.id!=='string'||!/^[A-Za-z0-9_-]{6,64}$/.test(data.id))throw Error('providerUnknown');
 return{providerId:'sg-'+data.id,status:'submitted' as const};
}
