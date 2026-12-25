"use client";
// The manual attendance picker: search by name, membership number or card, then the member's membership state
// and the outcome of a check-in before «تأكيد وحفظ» is pressed. The rule itself lives in lib/checkin-eligibility,
// which is what the server enforces in visit.add. This screen used to show nothing until the save came back
// refused (Ahmed, 2026-12-17).
import type {GymState,Member} from './lib/domain';
import {checkinEligibility} from './lib/checkin-eligibility';
import {displayDate} from './lib/display-date';
import {suggestMembers} from './lib/member-search';
import {MemberSearchField} from './member-search-suggest';

export default function CheckinPicker({state,members,today,value,onChange,query,onQuery,ar,label,member=null,id='checkin'}:{
 state:GymState;members:Member[];today:string;value:string;onChange:(id:string)=>void;query:string;onQuery:(q:string)=>void;ar:boolean;label:(m:Member)=>string;member?:Member|null;id?:string;
}){
 const t=(a:string,e:string)=>ar?a:e;
 const term=query.trim().toLowerCase();
 const options=members.filter(m=>!m.archived&&(!term||[m.name,m.membershipNumber,m.card,...(m.cards??[]).map(c=>c.code)].filter(Boolean).some(v=>String(v).toLowerCase().includes(term))));
 const suggestions=suggestMembers(state,members.filter(m=>!m.archived),query,ar,today);
 const picked=member??members.find(m=>m.id===value)??null,info=picked?checkinEligibility(state,picked,today,ar):null;
 const notice=info?<div className={'operation-notice'+(info.ok?'':' checkin-blocked')} role="status" data-eligible={info.ok?'yes':'no'}><b>{t('حالة العضوية','Membership state')}: {info.state}</b>{' · '}{t('ينتهي','Ends')} {displayDate(info.expires)}{info.reason&&<><br/>{info.reason}</>}</div>:null;
 // The member is already chosen when attendance is opened from their own file: there is nothing to search or
 // pick, but the state line and the reason are exactly what the receptionist needs before confirming. Hiding the
 // whole picker for that case hid the sentence too (Ahmed, 2026-12-17).
 if(member)return <>{notice}</>;
 return <>
  <MemberSearchField query={query} onQuery={v=>{onQuery(v);onChange('');}} rows={suggestions} ar={ar} onPick={onChange} label={t('ابحث عن العضو','Find the member')} placeholder={t('الاسم أو رقم العضوية أو الكارنيه','Name, membership number or card')}/>
  <label>{t('العضو','Member')}<select name="member" id={id} required value={value} onChange={e=>onChange(e.target.value)}><option value="" disabled>{t('اختر عضوًا...','Select a member...')}</option>{options.map(m=><option value={m.id} key={m.id}>{label(m)}{m.demo?t(' · تجريبي',' · Demo'):''}</option>)}</select></label>
  {notice}
  {term&&!options.length&&<p className="operation-notice">{t('لا عضو بهذا الاسم أو الرقم.','No member matches that name or number.')}</p>}
 </>;
}
