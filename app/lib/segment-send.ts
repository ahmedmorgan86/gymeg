import {createHash} from 'node:crypto';
import type {Member} from './domain.ts';
import {memberSegment,type Segment} from './segments.ts';
import {whatsappPhone} from './whatsapp.ts';

/** A segment send goes out from the club's own WhatsApp number, so it is capped.
 *  More than SEGMENT_SEND_CONFIRM_ABOVE recipients needs a second, explicit confirmation,
 *  and no single send may exceed SEGMENT_SEND_MAX. */
export const SEGMENT_SEND_CONFIRM_ABOVE=50;
export const SEGMENT_SEND_MAX=500;
export const SEGMENT_SEND_TEXT_MAX=900;

export type SegmentRecipient={memberId:string;name:string;to:string};

export type SegmentSkips={otherSegment:number;notEligible:number;noConsent:number;noNumber:number;duplicateNumber:number};

/** Who can actually receive the message.
 *  Right segment, still a live member of the branch, WhatsApp not switched off for them,
 *  and a number that produces a valid wa id. One message per number: two member cards
 *  on the same phone get one message, not two. */
export function segmentRecipients(members:Member[],segment:Segment):{recipients:SegmentRecipient[];skipped:SegmentSkips}{
 const skipped:SegmentSkips={otherSegment:0,notEligible:0,noConsent:0,noNumber:0,duplicateNumber:0};
 const seen=new Set<string>();
 const recipients:SegmentRecipient[]=[];
 for(const m of members){
  if(segment!=='all'&&memberSegment(m)!==segment){skipped.otherSegment+=1;continue;}
  if(m.archived||m.demo){skipped.notEligible+=1;continue;}
  if(m.whatsapp?.enabled===false){skipped.noConsent+=1;continue;}
  const raw=(m.phone??'').trim().replace(/[\s()-]/g,'');
  const to=whatsappPhone(m.phone??'')??(/^01[0125][0-9]{8}$/.test(raw)?'20'+raw.slice(1):null);
  if(!to){skipped.noNumber+=1;continue;}
  if(seen.has(to)){skipped.duplicateNumber+=1;continue;}
  seen.add(to);
  recipients.push({memberId:m.id,name:m.name,to});
 }
 return {recipients,skipped};
}

/** The same message typed with a stray space is still the same message. */
export function segmentSendText(text:string):string{
 return text.replace(/\s+/g,' ').trim().slice(0,SEGMENT_SEND_TEXT_MAX);
}

/** One key per segment, text and club day. Pressing send twice on the same day cannot
 *  produce a second set of rows, and the day boundary is the club's own day. */
export function segmentBatchKey(input:{owner:string;branch:string;segment:Segment;text:string;day:string}):string{
 return createHash('sha256').update(JSON.stringify(['segment-send',input.owner,input.branch,input.segment,segmentSendText(input.text),input.day])).digest('hex').slice(0,32);
}

/** One outbox row id per member inside a batch, derived rather than random, so a repeat
 *  press collides instead of queueing a second message. */
export function segmentOutboxId(batchKey:string,memberId:string):string{
 return createHash('sha256').update(JSON.stringify(['segment-send-row',batchKey,memberId])).digest('hex');
}

export type SegmentSendDecision='ok'|'noRecipients'|'tooMany'|'confirmLarge'|'dailyLimit';

export function segmentSendDecision(input:{recipients:number;remaining:number;confirmed:boolean}):SegmentSendDecision{
 if(input.recipients<1)return 'noRecipients';
 if(input.recipients>SEGMENT_SEND_MAX)return 'tooMany';
 if(input.recipients>Math.max(0,input.remaining))return 'dailyLimit';
 if(input.recipients>SEGMENT_SEND_CONFIRM_ABOVE&&!input.confirmed)return 'confirmLarge';
 return 'ok';
}

/** How many messages today's limit still allows, from what the worker recorded. */
export function segmentDailyRemaining(input:{limit:number;sentToday:number;sentDay:string;today:string}):number{
 const limit=Number.isFinite(input.limit)&&input.limit>0?Math.round(input.limit):250;
 const sent=input.sentDay===input.today?Math.max(0,Math.round(input.sentToday)):0;
 return Math.max(0,limit-sent);
}
