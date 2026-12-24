import type {Operation} from './domain';

/**
 * Keeping a check-in made while the service is down.
 *
 * The item is an ordinary outbox entry: the same `queue:` store the sync already drains, the same
 * `visit.offline` operation the domain already understands. What is new is where it comes from (a
 * 503 or an unreachable server, not the device being offline) and what it carries: the scan time
 * captured before the request, and the device's clock offset against the server's, so a
 * systematically wrong device shows up in one place instead of being inferred later.
 */
export type KeptItem={
  id:string;
  operation:Operation;
  error?:string;
  paused?:boolean;
  origin?:'outage'|'device';
  /** The route committed and then did more work; a throw after the commit answers as an outage for a visit that saved. */
  provisional?:boolean;
  /** The scan time as the device saw it, captured before the request. */
  at?:string;
  /** packet.serverNow − Date.now() at keep time. */
  offsetMs?:number;
};

export type KeepInput={
  type:'visit.scan'|'visit.add';
  branch:string;
  code?:string;
  member?:string;
  at:string;
  generation?:string;
  offsetMs?:number;
};

export const OUTBOX_CAP=1000;

/** The store key. Two users of one club on one device must not share a queue. */
export const queueKey=(p:{user:{id:string};owner:string;role:string})=>'queue:'+p.user.id+'|'+p.owner+'|'+p.role;

export function keptVisit(input:KeepInput,id:string):KeptItem{
  const operation:Operation={type:'visit.offline',branch:input.branch,at:input.at,generation:input.generation??'v1',...(input.offsetMs===undefined?{}:{offsetMs:input.offsetMs}),...(input.member?{member:input.member}:{code:(input.code??'').trim().toUpperCase()})} as unknown as Operation;
  return{id,operation,origin:'outage',provisional:true,at:input.at,offsetMs:input.offsetMs};
}

/**
 * Append, or refuse honestly at the cap.
 *
 * The cap protects the device's storage, and it is reachable now that a keep is not gated by the
 * offline switch: a multi-day outage at a busy desk can fill it. A refusal must never read as
 * "saved" and must never drop the item silently.
 */
export function appendKept(queue:KeptItem[],item:KeptItem):{queue:KeptItem[];full:boolean}{
  if(queue.length>=OUTBOX_CAP)return{queue,full:true};
  return{queue:[...queue,item],full:false};
}

export const keepCopy=(ar:boolean)=>({
  kept:ar?'لم يُسجّل بعد — سيُسجّل أول ما تعود الخدمة':'Not recorded yet — it will be recorded as soon as the service returns',
  full:ar?'الحضور ماتسجلش — الذاكرة المؤقتة على الجهاز امتلأت. امسح الكارت تاني بعد ما الخدمة ترجع.':"The check-in was not recorded — the device's pending list is full. Scan the card again once the service returns.",
  waiting:ar?'الخدمة مش متاحة. الحضور المعلق محفوظ على الجهاز وهيتسجل أول ما ترجع.':'Service unavailable. Pending attendance is stored on this device and will be recorded when the service returns.',
});
