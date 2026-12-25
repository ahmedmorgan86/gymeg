'use client';
import {useState} from 'react';
import {useTodayVisits,LAZY_STRICT,TODAY_ON} from './use-today-visits';
import type {GymState,Member} from './lib/domain';
import ClubBoard from './club-board';
import MemberSearchSuggest from './member-search-suggest';
import {suggestMembers} from './lib/member-search';
import {branchTotals,branchTotalsSum} from './lib/branch-totals';
import {branchMembers,renewalAttention,scopeLabel,REAL_SCOPE} from './lib/member-scope.ts';
import {reminderImpact} from './lib/reminder-impact.ts';
import {displayDate} from './lib/display-date';

/** Every branch side by side, so an owner running more than one branch does not have to
 *  switch the branch selector to see the club. Read-only: it aggregates the state the
 *  workspace already loaded and never writes. Kept in this file because the home screen is
 *  rendered by a test loader that only resolves .ts imports. */
function BranchSummary({state:s,ar,today,onBranch}:{state:GymState;ar:boolean;today:string;onBranch?:(branch:string)=>void}){
 const t=(a:string,e:string)=>ar?a:e;
 const money=(v:number)=>new Intl.NumberFormat(ar?'ar-EG-u-nu-latn':'en-GB',{style:'currency',currency:s.settings.currency}).format(v/100);
 const rows=branchTotals(s,today),total=branchTotalsSum(rows);
 return <section className="card"><h2>{t('كل الفروع','All branches')}</h2>
  <p className="small">{t('أرقام كل فرع جنب بعضها: الأعضاء، الاشتراكات النشطة، اللي ينتهي خلال 7 أيام، المتأخرات، والمحصّل اليوم. للقراءة فقط — للتحصيل أو التعديل افتح الفرع.','Every branch side by side: members, active memberships, ending within 7 days, outstanding dues and collected today. Read-only — open a branch to record anything.')+' '+scopeLabel(ar,REAL_SCOPE)}</p>
  <div className="branch-summary">
   {rows.map(r=><div className="branch-row" key={r.id}>
    <div className="branch-head">{onBranch?<button className="text-button" onClick={()=>onBranch(r.id)}>{r.name}</button>:<b>{r.name}</b>}</div>
    <dl className="branch-figures">
     <div><dt>{t('الأعضاء','Members')}</dt><dd>{r.members}</dd></div>
     <div><dt>{t('نشط','Active')}</dt><dd>{r.active}</dd></div>
     <div><dt>{t('ينتهي خلال 7 أيام','Ends in 7 days')}</dt><dd className={r.expiring?'overdue':''}>{r.expiring}</dd></div>
     <div><dt>{t('متأخرات','Outstanding')}</dt><dd>{money(r.dues)}</dd></div>
     <div><dt>{t('محصّل اليوم','Collected today')}</dt><dd>{money(r.collected)}</dd></div>
    </dl>
   </div>)}
   {rows.length>1&&<div className="branch-row branch-total">
    <div className="branch-head"><b>{t('الإجمالي','Total')}</b></div>
    <dl className="branch-figures">
     <div><dt>{t('الأعضاء','Members')}</dt><dd>{total.members}</dd></div>
     <div><dt>{t('نشط','Active')}</dt><dd>{total.active}</dd></div>
     <div><dt>{t('ينتهي خلال 7 أيام','Ends in 7 days')}</dt><dd>{total.expiring}</dd></div>
     <div><dt>{t('متأخرات','Outstanding')}</dt><dd>{money(total.dues)}</dd></div>
     <div><dt>{t('محصّل اليوم','Collected today')}</dt><dd>{money(total.collected)}</dd></div>
    </dl>
   </div>}
  </div>
 </section>;
}
import type {Role} from './lib/access';
type Task='add'|'renew'|'collect'|'checkin'|'freeze'|'members'|'reports'|'team'|'settings'|'classes'|'training';
const RECEPTION_LABELS:Record<string,string>={'member.register':'تسجيل عضو','member.details':'تعديل بيانات','visit.add':'حضور يدوي','visit.scan':'حضور بالكارت','visit.exit':'تسجيل خروج','payment.add':'تسجيل دفعة','invoice.pay':'تحصيل فاتورة','card.replace':'كارت بديل','card.serial':'تعديل باركود','card.restore':'استعادة كارت','backup.restore':'استعادة نسخة','member.freeze':'تجميد وفك تجميد','member.unfreeze':'تجميد وفك تجميد','class.book':'حجز حصة','class.cancel':'إلغاء حصة','device.check':'فحص الأجهزة','period.cancel':'إلغاء فترة مستقبلية'};
const RECEPTION_LABELS_EN:Record<string,string>={'member.register':'register a member','member.details':'edit details','visit.add':'manual check-in','visit.scan':'card check-in','visit.exit':'check-out','payment.add':'record a payment','invoice.pay':'collect an invoice','card.replace':'replacement card','card.serial':'edit a barcode','card.restore':'restore a card','backup.restore':'restore a backup','member.freeze':'freeze and unfreeze','member.unfreeze':'freeze and unfreeze','class.book':'book a class','class.cancel':'cancel a class','device.check':'run a device check','period.cancel':'cancel a booked future term'};
/** «أثر التذكيرات» - the absence half, the only half the club's own state can measure today.
 *  Ahmed approved the screen on 18 December; the reminder log it also needs (sent/read/reply per
 *  message, plus a booking timestamp) is not in the state the dashboard reads, so the card says that
 *  in one line instead of printing a number it cannot compute. */
function ReminderImpactCard({state,branch,ar,today,onMember}:{state:GymState;branch:string;ar:boolean;today:string;onMember?:(member:Member)=>void}){
 const t=(a:string,e:string)=>ar?a:e;
 const r=reminderImpact(state,today,branch);
 const better=r.delta<0,flat=r.delta===0;
 const day=(d:string)=>displayDate(d);
 return <section className="card" data-reminder-impact>
  <div className="section-head"><div>
   <h2>{t('أثر التذكيرات','Reminder impact')}</h2>
   <p className="small">{t('التذكيرات نفسها (قراءة/رد/حجز) هتتقاس لما سجلها يبقى متاح.','The reminders themselves (read, reply, booking) are measured once their log is available.')}</p>
  </div></div>
  <div className="reminder-figures">
   <div><b data-figure="current">{r.current}</b><span>{t('عضو نشط من غير ولا زيارة في آخر ٣٠ يوم','active members with no visit in the last 30 days')}</span><small>{day(r.from)} – {day(r.to)}</small></div>
   <div><b data-figure="previous">{r.previous}</b><span>{t('نفس المقياس في الـ٣٠ يوم اللي قبلهم','the same measure in the 30 days before')}</span><small>{day(r.previousFrom)} – {day(r.previousTo)}</small></div>
   <div data-trend={better?'better':flat?'flat':'worse'}><b data-figure="delta">{(r.delta>0?'+':'')+r.delta}</b><span>{flat?t('زي ما هو','Unchanged'):better?t('أحسن من الفترة اللي قبلها','Better than the window before'):t('أسوأ من الفترة اللي قبلها','Worse than the window before')}</span></div>
  </div>
  {r.members.length===0?<p className="small">{t('مفيش عضو نشط من غير زيارة في آخر ٣٠ يوم.','No active member has gone 30 days without a visit.')}</p>:
  <div className="table-wrap table-stack"><table><thead><tr>
   <th>{t('العضو','Member')}</th><th>{t('آخر زيارة','Last visit')}</th><th>{t('الموبايل','Mobile')}</th>
  </tr></thead><tbody>
   {r.members.map(a=>{const m=a.member;return <tr key={a.id}>
    <td data-label={t('العضو','Member')}>{onMember?<button className="text-button" onClick={()=>onMember(m)}>{m.name}</button>:m.name}</td>
    <td data-label={t('آخر زيارة','Last visit')}>{a.lastVisit?<>{day(a.lastVisit)} <small>({a.daysSince} {t('يوم','days')})</small></>:t('ولا زيارة','Never')}</td>
    <td data-label={t('الموبايل','Mobile')} dir="ltr">{m.phone}</td>
   </tr>})}
  </tbody></table></div>}
 </section>;
}

export default function DailyHome({state,branch,role,ar,today,canEdit,admin,grants=[],onTask,onMember,owner,onBranch,withBoard=true,visitsOmitted=false}:{visitsOmitted?:boolean;owner?:string;state:GymState;branch:string;role:Role;ar:boolean;today:string;canEdit:boolean;admin:boolean;grants?:string[];onTask:(task:Task)=>void;onMember:(member:Member)=>void;onBranch?:(branch:string)=>void;withBoard?:boolean}){
 const [query,setQuery]=useState('');
 const t=(a:string,e:string)=>ar?a:e;
 // A reception account acts on exactly what the owner granted it; canEdit stays the
 // owner/manager switch. Each check below asks about the operation, not the role.
 const can=(type:string)=>canEdit||grants.includes(type);
 const granted=role==='reception'&&!canEdit&&grants.length>0;
 const members=branchMembers(state,branch,REAL_SCOPE);const {data:todayData,failed:todayFailed,retry:todayRetry}=useTodayVisits(state,owner,branch,today),todayStrict=LAZY_STRICT&&TODAY_ON&&!todayData;
 const renewals=renewalAttention(members,today);
 // The rows under the field come from lib/member-search: three letters, the same people the
 // console offers, each with the state of their subscription. Nothing is fetched for it.
 const suggestions=suggestMembers(state,members,query,ar,today);
 const tasks:{id:Task;title:string;detail:string;write?:boolean;perm?:string}[]=role==='coach'?[
 {id:'training',title:t('1. تسجيل جلسة تدريب','1. Log a training session'),detail:t('افتح برامج أعضائك وسجّل المجموعات','Open your members’ programs and log their sets')},
 {id:'classes',title:t('2. حصصك اليوم','2. Your classes today'),detail:t('مواعيد الحصص والحجوزات','Class times and bookings')},
 {id:'members',title:t('3. أعضاؤك','3. Your members'),detail:t('ملفات الأعضاء المسندين إليك','Profiles of the members assigned to you')}
]:role==='reception'?[
 {id:'members',title:t('البحث عن عضو','Find a member'),detail:t('بيانات العضو وحالة اشتراكه','Member details and membership status')},
 {id:'classes',title:t('جدول الحصص','Class schedule'),detail:t('مواعيد الحصص والحجوزات','Class times and bookings')},
 ...(grants.includes('member.freeze')?[{id:'freeze' as Task,perm:'member.freeze',title:t('تجميد وفك تجميد','Freeze and unfreeze'),detail:t('أوقف اشتراك عضو أو ارجعه','Pause a membership or bring it back'),write:true}]:[])
 ]:[
 {id:'add',perm:'member.register',title:t('1. إضافة عضو','1. Add member'),detail:t('أنشئ الملف، ثم اختر الاشتراك','Create a profile, then choose a membership'),write:true},
 {id:'renew',perm:'plan.assign',title:t('2. اشتراك أو تجديد','2. Subscribe or renew'),detail:t('اختر العضو والباقة وتاريخ البداية','Choose the member, package and start date'),write:true},
 {id:'collect',perm:'invoice.pay',title:t('3. تحصيل مستحقات','3. Collect a balance'),detail:t('افتح الفاتورة وسجّل المبلغ المدفوع','Open an invoice and record its payment'),write:true},
 {id:'checkin',perm:'visit.scan',title:t('4. تسجيل حضور','4. Check in'),detail:t('سجّل دخول العضو صاحب الاشتراك النشط','Check in a member with an active membership'),write:true}
 ];
 return <section className="daily-home">{withBoard&&<ClubBoard state={state} branch={branch} today={today} ar={ar} canCheckin={canEdit} canAdd={canEdit} canSeeMoney={grants.includes('invoice.pay')} canCollect={grants.includes('invoice.pay')} onTask={(task)=>onTask(task)}/>}<div className="section-head"><div><span className="eyebrow">{t('مساحة النادي','CLUB WORKSPACE')}</span><h1>{role==='owner'?t('أهلًا، ابدأ إدارة ناديك','Welcome, manage your club'):role==='manager'?t('ابدأ تشغيل اليوم','Start today’s operations'):role==='coach'?t('مساحة المدرب','Coach workspace'):t('مساحة الموظف','Staff workspace')}</h1><p>{state.branches.find(b=>b.id===branch)?.name} · {role==='owner'?t('صاحب النادي','Club owner'):role==='manager'?t('مدير النادي','Club manager'):role==='coach'?t('مدرب — برامج وحصص أعضائك','Coach — your members’ programs and classes'):(granted?t('موظف استقبال — بصلاحيات محددة','Reception — limited permissions'):t('موظف استقبال — عرض فقط','Reception — read only'))}</p></div></div>
 {!canEdit&&<p className="operation-notice">{role==='reception'?(granted?t(`حسابك مسموح له بـ: ${grants.map(g=>RECEPTION_LABELS[g]??g).join('، ')}. أي إجراء خارج هذه القائمة يحتاج المالك أو المدير.`,`Your account may: ${grants.map(g=>RECEPTION_LABELS_EN[g]??g).join(', ')}. Anything outside that list needs the owner or a manager.`):t('حسابك يعرض البيانات فقط. اطلب من المالك أو المدير تسجيل الحضور أو التحصيل.','Your account can view records. Ask an owner or manager to record attendance or payments.')):role==='coach'?t('تعديل برامج التدريب وتسجيل جلسات أعضائك متاح لك. بقية التعديلات للأدمن وصاحب النادي.','You can edit your members’ training programs and log their sessions. Other edits are for administrators and the owner.'):t('التعديل غير متاح حاليًا؛ يمكنك مراجعة البيانات.','Editing is currently unavailable; you can review records.')}</p>}
 {(role==='owner'||role==='manager')&&<ReminderImpactCard state={state} branch={branch} ar={ar} today={today} onMember={onMember}/>}
 {state.branches.length>1&&(role==='owner'||role==='manager')&&<BranchSummary state={state} ar={ar} today={today} onBranch={onBranch}/>}
 <section className="card"><h2>{t('ماذا تريد أن تفعل؟','What would you like to do?')}</h2><div className="daily-actions">{tasks.map(task=><button className="daily-action" key={task.id} disabled={task.write&&!(task.perm?can(task.perm):canEdit)} onClick={()=>onTask(task.id)}><strong>{task.title}</strong><span>{task.detail}</span></button>)}</div></section>
 <section className="card"><h2>{t('ملف العضو في مكان واحد','One place for each member')}</h2><label style={{display:'block'}}><span style={{display:'block',marginBottom:'6px'}}>{t('ابحث عن عضو','Search for a member')}</span><input type="search" style={{width:'100%'}} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('الاسم أو الموبايل أو رقم العضوية أو الكارت','Name, phone, membership no. or card')}/></label><p>{t('افتح الملف لمراجعة الاشتراك والحضور والمدفوعات حسب صلاحيتك.','Open the profile for membership, visits and payments allowed by your role.')}</p>{query.trim()&&!suggestions.length&&<p>{t('لا توجد نتائج في هذا الفرع.','No matches in this branch.')}</p>}<MemberSearchSuggest rows={suggestions} ar={ar} onPick={id=>{const picked=members.find(m=>m.id===id);if(picked)onMember(picked);}}/></section>
 <div className="daily-columns">{role!=='coach'&&<section className="card"><h2>{t('تجديدات تحتاج متابعة','Renewals needing attention')} · {renewals.length}</h2><p>{t('اشتراك لم يُفعّل، أو انتهت صلاحيته، أو ينتهي خلال 7 أيام.','Awaiting subscription, expired, or expiring within 7 days.')}</p>{renewals.slice(0,5).map(m=><button className="daily-action" key={m.id} onClick={()=>onMember(m)}><strong>{m.name}</strong><span>{m.awaitingSubscription?t('بانتظار اختيار باقة','Awaiting package'):m.expires}</span></button>)}{!renewals.length&&<p>{t('لا توجد اشتراكات تحتاج متابعة الآن.','No memberships need attention now.')}</p>}</section>}<section className="card"><h2>{t('ملخص اليوم','Today at a glance')}</h2><p>{t('أعضاء الفرع الحقيقيون: ','Real branch members: ')}<b>{members.length}</b> <span className="small">({scopeLabel(ar,{...REAL_SCOPE,branchName:state.branches.find(b=>b.id===branch)?.name})})</span></p><p>{t('زيارات اليوم الحقيقية: ','Today’s real member visits: ')}<b>{todayStrict||visitsOmitted?'—':(todayData?todayData.count:state.visits.filter(v=>v.branch===branch&&v.day===today&&members.some(m=>m.id===v.member)).length)}</b>{todayStrict&&todayFailed&&<> <button className="button secondary" onClick={todayRetry}>{t('إعادة المحاولة','Retry')}</button></>}</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:'8px',marginTop:'10px'}}>{role!=='reception'&&role!=='coach'&&<button className="button secondary" style={{width:'100%',margin:0}} onClick={()=>onTask('reports')}>{t('عرض التقارير التفصيلية','View detailed reports')}</button>}{admin&&<button className="button secondary" style={{width:'100%',margin:0}} onClick={()=>onTask('team')}>{t('صلاحيات المدير والموظفين','Manager & staff permissions')}</button>}{admin&&<button className="button secondary" style={{width:'100%',margin:0}} onClick={()=>onTask('settings')}>{t('إعداد النادي','Set up club')}</button>}</div></section></div>
 </section>;
}
