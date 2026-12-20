"use client";
import {QrCode,MessageCircle,Dumbbell,CalendarDays,ArrowUpRight} from 'lucide-react';
import type {memberView} from '../lib/member-view';
import {displayDateTime} from '../lib/display-date';import {memberDashboard} from '../lib/member-dashboard';import {trainingText} from '../lib/training';
import {arabicCount,arabicForms} from '../lib/arabic-count';import {GoalRing} from '../control-room';
type Data=ReturnType<typeof memberView>;
// The plan name is typed by the club, so it can be in one language only. An English screen never
// prints an Arabic plan name (and the Arabic screen keeps whatever the club typed), and the line
// falls back to the generic plan hint instead.
const planLabel=(plan:string|null,ar:boolean)=>{
 if(!plan)return '';
 if(ar)return plan;
 return /[A-Za-z]/.test(plan)?plan:'';
};

export default function MemberDashboard({data,ar,onPass,onNavigate}:{data:Data;ar:boolean;onPass:()=>void;onNavigate:(tab:'training'|'payments'|'messages'|'attendance')=>void}){const t=(a:string,b:string)=>ar?a:b,{weekly,next,left,percent}=memberDashboard(data),money=(n:number)=>new Intl.NumberFormat(ar?'ar-EG-u-nu-latn':'en-GB',{style:'currency',currency:data.gym.currency}).format(n/100);
 return <section className="member-dashboard" aria-label={t('ملخص يومك','Your day at a glance')}><div className="member-quick-actions"><button onClick={onPass}><QrCode size={22}/><span>{t('كارت الدخول','Entry pass')}</span></button><button onClick={()=>onNavigate('training')}><Dumbbell size={22}/><span>{t('برنامجي','My program')}</span></button><button onClick={()=>onNavigate('messages')}><MessageCircle size={22}/><span>{t('تواصل مع النادي','Contact club')}</span></button></div><div className="member-focus-grid"><article className="member-term-card gx-member-term"><GoalRing value={percent} target={100} ar={ar} label={t('من فترتك الحالية','of your current term')} detail={left===null?t('راجع تفاصيل العضوية','See membership details'):t('الأيام المتبقية: ','Days left: ')+left}/><div><small>{t('الفترة الحالية','CURRENT TERM')}</small><b>{left===null?t('راجع تفاصيل العضوية','See membership details'):t('الأيام المتبقية: ','Days left: ')+left}</b></div><div className="member-term-track" role="progressbar" aria-label={t('المدة المتبقية من الفترة الحالية','Current term remaining')} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}><span style={{width:percent+'%'}}/></div><p>{planLabel(data.membership.plan,ar)||t('تفاصيل باقتك في بياناتي','Find your plan under My profile')}</p></article><button className="member-focus-card" onClick={()=>onNavigate('attendance')}><span><CalendarDays size={18}/>{t('آخر 7 أيام','LAST 7 DAYS')}</span><b>{ar?arabicCount(weekly,arabicForms.visit):<>{weekly} <small>{weekly===1?'visit':'visits'}</small></>}</b><small>{t('استعرض سجل حضورك','View your attendance')} <ArrowUpRight size={14}/></small></button><button className="member-focus-card" onClick={()=>onNavigate('payments')}><span>{t('حسابك مع النادي','YOUR CLUB ACCOUNT')}</span><b>{money(data.membership.outstanding)}</b><small>{data.membership.outstanding?t('مبلغ مستحق على الفواتير','Outstanding on invoices'):t('لا توجد فواتير مستحقة حاليًا','No outstanding invoices')}</small></button></div>{next&&<article className="member-next-class"><span className="member-next-icon"><CalendarDays size={24}/></span><div><small>{t('حجزك القادم','YOUR NEXT BOOKING')}</small><h3>{trainingText(next.title,ar)}</h3><p>{displayDateTime(next.at,ar,data.gym.timezone)}</p></div></article>}</section>;
}
