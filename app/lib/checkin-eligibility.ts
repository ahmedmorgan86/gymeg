// Whether a manual check-in will be accepted, and why not. Kept out of the component so the sentence the
// receptionist reads, the state of the confirm button and the node tests all use one rule.
import type {GymState,Member} from './domain.ts';
import {membershipIssue} from './extensions.ts';
import {membershipPeriod} from './membership-periods.ts';
import {debt,receptionPolicy} from './member-console.ts';
import {shiftIssue} from './coaches-shifts.ts';

export type CheckinEligibility={state:string;reason:string|null;ok:boolean;expires:string};
export function checkinEligibility(state:GymState,member:Member,today:string,ar:boolean,now=new Date().toISOString()):CheckinEligibility{
 const t=(a:string,e:string)=>ar?a:e;
 const issue=membershipIssue(state,member,today),existing=state.visits.find(v=>v.member===member.id&&v.day===today);
 // The server lets a quota refusal through when the member is already in today and the period counts days, so the
 // button must not block a case the save would accept.
 const hard=issue&&!(issue==='quota'&&existing&&membershipPeriod(member,today)?.quotaMode!=='sessions')?issue:null;
 const owed=receptionPolicy(state).blockDebt&&debt(state,member.id)>0,shift=shiftIssue(state,member,now);
 const label=hard==='frozen'?t('مجمّد','Frozen'):hard==='quota'?t('الحصص مستهلكة','Sessions used up'):hard?t('غير ساري','Not active'):t('ساري','Active');
 const reason=hard==='frozen'?t('الاشتراك مجمّد، فلا يمكن تسجيل الحضور.','The subscription is frozen, so attendance cannot be recorded.')
  :hard==='quota'?t('العضو استهلك كل حصص الفترة الحالية.','The member has used every session in the current period.')
  :hard?t('الاشتراك منتهٍ أو لم يبدأ بعد.','The subscription has ended or has not started yet.')
  :owed?t('عليه مديونية، وسياسة النادي تمنع الدخول قبل السداد.','The member owes a balance and the club blocks entry until it is paid.')
  :shift?t('خارج موعد شيفت العضو.','Outside the member shift.')
  :null;
 // The end the receptionist needs is the period the member is in, not the last booked one: the
 // stored Member.expires is the last booked end (member.renew builds the next period from it).
 return{state:label,reason,ok:!reason,expires:membershipPeriod(member,today)?.end??member.expires};
}
