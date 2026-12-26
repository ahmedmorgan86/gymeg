import type {Member} from './domain.ts';
import {firstNameOf} from './member-name.ts';
import {memberPhoneDigits} from './member-phone-format.ts';

/** Gender segmentation for the member list and for group messages.
 *  A member with no gender recorded is its own segment: the club must never be told
 *  that an unrecorded member is a man or a woman. */
export const SEGMENTS=['all','male','female','unspecified'] as const;
export type Segment=(typeof SEGMENTS)[number];
export const segmentLabels:Record<Segment,{ar:string;en:string}>={
 all:{ar:'الكل',en:'All'},
 male:{ar:'رجال',en:'Men'},
 female:{ar:'نساء',en:'Women'},
 unspecified:{ar:'غير محدد',en:'Not specified'},
};

export function memberSegment(m:Pick<Member,'gender'>):Segment{
 return m.gender==='male'?'male':m.gender==='female'?'female':'unspecified';
}

export function segmentMembers<T extends Pick<Member,'gender'>>(members:T[],segment:Segment):T[]{
 return segment==='all'?members:members.filter(m=>memberSegment(m)===segment);
}

export function segmentCounts(members:Pick<Member,'gender'>[]):Record<Segment,number>{
 const out:Record<Segment,number>={all:members.length,male:0,female:0,unspecified:0};
 for(const m of members)out[memberSegment(m)]+=1;
 return out;
}

/** Phones ready for WhatsApp: digits only, no empty numbers, no duplicates.
 *  A member with no phone is skipped instead of producing a broken link. */
export function segmentPhones(members:Pick<Member,'phone'>[]):string[]{
 const seen=new Set<string>();
 const out:string[]=[];
 for(const m of members){
  // The same rule the send path uses: a number that cannot be read is left out rather than
  // copied as local digits, because a wa.me link without a country code reaches nobody.
  const digits=memberPhoneDigits(m.phone);
  if(!digits||seen.has(digits))continue;
  seen.add(digits);
  out.push(digits);
 }
 return out;
}

/** One message for the whole segment. {name} is replaced with the member's first name
 *  so a bulk send still reads like a person wrote it - the same first name the consent sentence
 *  uses, so "عبد الرحمن محمد" is not greeted as "عبد" (25 December 2026). */
export function segmentMessage(text:string,member:Pick<Member,'name'>):string{
 const first=firstNameOf(member.name);
 return text.replace(/\{name\}/g,first);
}
