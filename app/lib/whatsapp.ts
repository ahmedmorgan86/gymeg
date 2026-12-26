import {z} from 'zod';
import {normalizeMemberPhone} from './member-phone-format.ts';
import {displayDate} from './display-date.ts';
import {bookedExpiry,displayExpiry} from './membership-periods.ts';
import type {GymState,Member} from './domain.ts';
import {dayAt,days,addDays} from './domain.ts';
const iso=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>Number.isFinite(Date.parse(x))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x);
export const whatsappRule=z.object({id:z.string().uuid(),branch:z.string().min(1).max(250),name:z.string().trim().min(1).max(100),kind:z.enum(['welcome','policy','birthday','occasion','absence','renewal','expired']),enabled:z.boolean(),time:z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/).default('09:00'),template:z.string().regex(/^[a-z0-9_]{1,512}$/),language:z.enum(['ar','en','en_US','en_GB']),offset:z.number().int().min(1).max(90),date:iso.optional(),parameters:z.array(z.string().max(500)).max(10),document:z.string().url().max(2000).optional(),messageText:z.string().max(2000).optional(),createdAt:z.string().datetime()}).strict().refine(r=>r.kind!=='occasion'||!!r.date).refine(r=>!r.document||r.document.startsWith('https://'));
export type WhatsAppRule=z.infer<typeof whatsappRule>;
// A member's number is stored however the club typed it: +2010…, 002010…, or the local
// 010… form. All three normalise to the digits-only international form the provider wants,
// through the same normalizeMemberPhone every other path uses. A number that cannot be
// normalised returns null, and the caller counts the member as skipped rather than sending
// to a guess; the club sees that member on the WhatsApp page instead of losing the reminder.
// Egypt-first: the local forms above are Egyptian, because that is where the clubs are. A club
// in another country needs its own local-number rule here, and there is no country parameter
// to fall back on any more - the one that existed was only ever called with its default.
export function whatsappPhone(raw:string){
 // One rule for storage, the send path and the club's own "this number will not arrive"
 // warning: whatever shape a number was stored in, it is read by normalizeMemberPhone and
 // nothing else. When that cannot read the number this returns null and the caller skips the
 // member instead of sending to a number it guessed - a message to the wrong person is worse
 // than a message that did not go out, and the club sees the skipped member either way.
 const e164=normalizeMemberPhone(raw);
 return e164?e164.slice(1):null;
}
export function renderParameter(text:string,m:Member,gym:string,extra?:{branch?:string;balance?:string;date?:string;occasion?:string;expires?:string;currentEnd?:string}){return text.replaceAll('{name}',m.name).replaceAll('{gym}',gym).replaceAll('{expires}',displayDate(extra?.expires??m.expires)).replaceAll('{currentEnd}',extra?.currentEnd?displayDate(extra.currentEnd):'').replaceAll('{branch}',extra?.branch??m.branch).replaceAll('{balance}',extra?.balance??'0').replaceAll('{date}',extra?.date??'').replaceAll('{occasion}',extra?.occasion??'');}
export type WhatsAppSkip={member:string;name:string;reason:'no-consent'|'phone'};
export type WhatsAppPlan={jobs:{member:string;occurrence:string;to:string;parameters:string[]}[];skipped:WhatsAppSkip[]};
export function dueMessagesReport(state:GymState,rule:WhatsAppRule,now:string,lastVisits?:ReadonlyMap<string,string>):WhatsAppPlan{
 if(!rule.enabled||!state.branches.some(b=>b.id===rule.branch))return{jobs:[],skipped:[]};
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:state.settings.timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(now));
 if(clock<rule.time)return{jobs:[],skipped:[]};
 const today=dayAt(now,state.settings.timezone),createdDay=dayAt(rule.createdAt,state.settings.timezone);
 const jobs:WhatsAppPlan['jobs']=[],skipped:WhatsAppSkip[]=[];
 for(const m of state.members){
  if(m.branch!==rule.branch||m.archived||m.demo)continue;
  let occurrence='';
  const last=lastVisits?((lastVisits.get(m.id)??'')>m.joined?lastVisits.get(m.id)!:m.joined):state.visits.filter(v=>v.member===m.id&&v.branch===rule.branch&&v.day<=today).reduce((d,v)=>v.day>d?v.day:d,m.joined);
  switch(rule.kind){
   case'welcome':case'policy':if(m.joined>=createdDay&&m.joined<=today&&days(m.joined,today)<=7)occurrence=m.joined;break;
   case'birthday':if(m.health?.birthDate?.slice(5)===today.slice(5))occurrence=today;break;
   case'occasion':if(rule.date===today)occurrence=today;break;
   case'absence':if(m.joined<=today&&m.expires>=today&&days(last,today)>=rule.offset)occurrence=last;break;
   case'renewal':if(m.expires===addDays(today,rule.offset))occurrence=m.expires;break;
   case'expired':if(m.expires<today&&days(m.expires,today)<=7)occurrence=m.expires;break;
  }
  if(!occurrence)continue;
  if(!m.whatsapp?.enabled){skipped.push({member:m.id,name:m.name,reason:'no-consent'});continue;}
  const to=whatsappPhone(m.phone);
  if(!to){skipped.push({member:m.id,name:m.name,reason:'phone'});continue;}
  jobs.push({member:m.id,occurrence,to,parameters:rule.parameters.map(p=>renderParameter(p,m,state.settings.name,{expires:bookedExpiry(m),currentEnd:displayExpiry(m,today)}))});
 }
 return{jobs,skipped};
}
export function dueMessages(state:GymState,rule:WhatsAppRule,now:string,lastVisits?:ReadonlyMap<string,string>){return dueMessagesReport(state,rule,now,lastVisits).jobs;}
export function templateMessage(rule:WhatsAppRule,to:string,parameters:string[]){const components:unknown[]=[];if(rule.document)components.push({type:'header',parameters:[{type:'document',document:{link:rule.document,filename:'Club-policy.pdf'}}]});if(parameters.length)components.push({type:'body',parameters:parameters.map(text=>({type:'text',text}))});return{messaging_product:'whatsapp',recipient_type:'individual',to,type:'template',template:{name:rule.template,language:{code:rule.language},...(components.length?{components}:{})}};}
