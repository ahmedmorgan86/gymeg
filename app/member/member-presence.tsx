"use client";
import {CheckCircle2} from 'lucide-react';
import {arabicCount,arabicForms} from '../lib/arabic-count';
import {visitClock,visitStillPresent} from '../lib/presence-rule';
import {displayTime} from '../lib/display-date';
import type {memberView} from '../lib/member-view';
type Data=ReturnType<typeof memberView>;
/** The member's own live state: a green chip with the check-in time and how long they have been in, or nothing when they are not in the club. */
export default function MemberPresence({data,ar}:{data:Data;ar:boolean}){
 const now=Date.parse(data.occupancyAsOf);
 const visit=data.visits.filter(v=>visitStillPresent(v,now,data.autoExitMinutes)).sort((a,b)=>Date.parse(visitClock(b))-Date.parse(visitClock(a)))[0];
 if(!visit)return null;
 const clock=visitClock(visit),minutes=Math.max(0,Math.round((now-Date.parse(clock))/60000));
 const t=(a:string,b:string)=>ar?a:b;
 return <p className="member-checkin" role="status"><span className="member-checkin-chip"><CheckCircle2 size={13}/>{t('متواجد الآن','Present now')}</span><span>{t('دخلت','Checked in')} {displayTime(clock,ar,data.gym.timezone)} · {ar?`${arabicCount(minutes,arabicForms.minute)}`:`${minutes} min`}</span></p>;
}
