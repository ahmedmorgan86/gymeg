// The member search box: what a typed query is matched against, and which rows the suggestion
// list shows. One rule for the dashboard, the member console and the card printer, so the same
// three letters find the same person on every screen (25 Dec 2026, Ahmed's search-box pass).
import type {GymState,Member} from './domain.ts';
import {memberSummary,normalizeArabic,normalizeDigits} from './member-console.ts';
import {displayMemberPhone} from './member-phone-format.ts';

/** Three letters is where a member search stops guessing and starts narrowing. */
export const MIN_QUERY=3;

/** A query or a field, written the one way both sides are compared: Arabic letters unified,
 *  Arabic-Indic digits turned Western, lower case, no surrounding spaces. */
export function searchKey(value:string){return normalizeArabic(normalizeDigits(typeof value==='string'?value:'')).toLocaleLowerCase().trim();}

/** What the member search box looks at: name, both phones, the membership number and every card
 *  the member has held. Kept to those fields on purpose: the console's own table filter is
 *  broader (plan, dates, debt), and a suggestion list that matched a plan name would offer a row
 *  the person did not type. */
export function memberHaystack(m:Member){return searchKey([m.name,m.phone,displayMemberPhone(m.phone),m.extraPhone,displayMemberPhone(m.extraPhone),m.membershipNumber,m.card,...(m.cards??[]).map(c=>c.code)].filter(Boolean).join(' '));}

/** Records whose haystack contains the query, in the order given, at most `limit`. Every search
 *  field in the app goes through this one rule: three letters before anything is suggested, the
 *  same Arabic folding, and the same ceiling, so a list never covers the page it sits on. */
export function matchingRecords<T>(records: readonly T[], query: string, haystack: (item: T) => string, limit = 8): T[] {
  const key = searchKey(query);
  if (key.length < MIN_QUERY) return [];
  const rows: T[] = [];
  for (const item of records) {
    if (rows.length >= limit) break;
    if (!haystack(item).includes(key)) continue;
    rows.push(item);
  }
  return rows;
}

export type MemberTone='active'|'warning'|'expired';
export type MemberSuggestion={member:Member;state:string;tone:MemberTone};

/** The membership state in the same words the console's subscription badge uses, so the row
 *  under the search field and the badge in the table never disagree. */
export function memberStateText(x:ReturnType<typeof memberSummary>,ar:boolean){
 const t=(a:string,e:string)=>ar?a:e;
 return x.remaining<0?t('انتهى الاشتراك','Expired'):x.status==='warning'?t('قريب من الانتهاء','Expiring soon'):x.status==='active'?t('اشتراك ساري','Active'):x.issue==='quota'?t('نفدت الحصص','Sessions exhausted'):t('غير مفعل / غير متاح','Inactive / unavailable');
}

/** The rows under the field: at most `limit` members whose name, phone, membership number or card
 *  contain the query, each with the state of their subscription. Below MIN_QUERY letters there is
 *  nothing to suggest — a list that appears on one letter is a list that covers the page. */
export function suggestMembers(state:GymState,members:Member[],query:string,ar:boolean,now:string,limit=8):MemberSuggestion[]{
 const rows:MemberSuggestion[]=[];
 for(const m of matchingRecords(members,query,memberHaystack,limit)){
  const x=memberSummary(state,m,now);
  const tone:MemberTone=x.remaining<0||x.status==='expired'?'expired':x.status==='warning'?'warning':'active';
  rows.push({member:m,state:memberStateText(x,ar),tone});
 }
 return rows;
}
