'use client';
import {useEffect,useRef,useState} from 'react';
import {arabicCount,arabicForms} from './lib/arabic-count';
import type {GymState} from './lib/domain';
import {SEGMENTS,segmentCounts,segmentLabels,segmentMembers,segmentMessage,segmentPhones,type Segment} from './lib/segments';
import {displayMemberPhone,memberPhoneDigits} from './lib/member-phone-format';

type Progress={sent:number;failed:number;pending:number;sending:number;total:number};

/** Gender segmentation and a group message that goes out one member at a time.
 *  The club can see how many men, women and unrecorded members it has, take one of those
 *  groups, and send the same text to each of them through WhatsApp without a bulk-send
 *  account, which is what the club actually has today. Sending is queued on the server:
 *  the browser never decides who gets the message. */
export default function SegmentsPanel({state:s,branch,ar,owner}:{state:GymState;branch:string;ar:boolean;owner:string}){
 const t=(a:string,e:string)=>ar?a:e;
 const [segment,setSegment]=useState<Segment>('all');
 const [text,setText]=useState('');
 const [index,setIndex]=useState(0);
 const [notice,setNotice]=useState('');
 const [confirming,setConfirming]=useState(false);
 const [confirmedLarge,setConfirmedLarge]=useState(false);
 const [sending,setSending]=useState(false);
 const [sendNotice,setSendNotice]=useState('');
 const [progress,setProgress]=useState<Progress|null>(null);
 const cancelled=useRef(false);
 useEffect(()=>()=>{cancelled.current=true;},[]);
 const members=s.members.filter(m=>m.branch===branch&&!m.archived&&!m.demo);
 const counts=segmentCounts(members);
 const chosen=segmentMembers(members,segment);
 // A member counts as reachable only when the number can be read the way the sender reads it.
 const hasNumber=(m:{phone?:string})=>memberPhoneDigits(m?.phone??'')!=='';
 const reachable=chosen.filter(hasNumber);
 const position=Math.min(index,Math.max(reachable.length-1,0));
 const current=reachable[position];
 const large=reachable.length>50;
 function pick(next:Segment){setSegment(next);setIndex(0);setNotice('');setConfirming(false);setConfirmedLarge(false);setSendNotice('');setProgress(null);}
 function open(){
  if(!current||!text.trim())return;
  const digits=memberPhoneDigits(current.phone??'');
  if(!digits)return;
  const message=segmentMessage(text,current);
  window.open(`https://wa.me/${digits}?text=${encodeURIComponent(message)}`,'_blank','noopener,noreferrer');
  setNotice(t(`تم فتح واتساب على رقم ${current.name}.`,`Opened WhatsApp for ${current.name}.`));
  setIndex(Math.min(position+1,reachable.length-1));
 }
 async function copy(){
  const phones=segmentPhones(chosen);
  try{
   await navigator.clipboard.writeText(phones.join('\n'));
   setNotice(t(`تم نسخ ${arabicCount(phones.length,arabicForms.number)} من الشريحة.`,`Copied ${phones.length} numbers from the segment.`));
  }catch{
   setNotice(t('المتصفح منع النسخ. افتح الأعضاء واحد واحد من الزرار.','The browser blocked copying. Use the WhatsApp button member by member.'));
  }
 }
 function sendError(d:{error?:string;recipients?:number;remaining?:number}){
  switch(d.error){
   case 'noConnection':return t('لا يوجد رقم واتساب موصول بالنادي. اربط الرقم من صفحة واتساب الأول.','No WhatsApp number is connected for the club. Connect it on the WhatsApp page first.');
   case 'plan':return t('خطة الكلوب الحالية مش بتشمل رسايل واتساب.','The club plan does not include WhatsApp messages.');
   case 'license':return t('الاشتراك موقوف، والإرسال مقفول. افتح الأندية والتراخيص للتفعيل أو التجديد.','The subscription is not active, so sending is blocked. Open Clubs & licenses to activate or renew.');
   case 'confirmLarge':return t(`الشريحة فيها ${arabicCount(d.recipients??0,arabicForms.member)}. لازم تأكد الإرسال لعدد كبير.`,`${d.recipients??0} members in this segment. Confirm the large send.`);
   case 'dailyLimit':return t(`حد الرسايل اليومي مش كافي (فاضل ${d.remaining??0}).`,`Today's message limit is not enough (${d.remaining??0} left).`);
   case 'tooMany':return t('الحد الأقصى 500 عضو في المرة الواحدة.','At most 500 members in one send.');
   case 'noRecipients':return t('لا يوجد عضو في هذه الشريحة لديه رقم وواتساب مفعّل.','No member in this segment has a number with WhatsApp enabled.');
   case 'forbidden':return t('مش مسموح لك بالإرسال.','You are not allowed to send.');
   default:return t('تعذر تجهيز الإرسال. جرّب تاني.','Could not prepare the send. Try again.');
  }
 }
 async function watch(batch:string){
  for(let i=0;i<20;i++){
   await new Promise(r=>setTimeout(r,4000));
   if(cancelled.current)return;
   try{
    const r=await fetch('/api/whatsapp/segment?branch='+encodeURIComponent(branch)+'&batch='+batch,{cache:'no-store',headers:{'X-GymOS-Tenant':owner}});
    if(!r.ok)continue;
    const d=await r.json() as {counts?:Progress};
    if(!d.counts)continue;
    setProgress(d.counts);
    if(d.counts.pending+d.counts.sending===0)return;
   }catch{/* a dropped poll is not a failed send */}
  }
 }
 async function send(){
  if(!text.trim()||!reachable.length)return;
  setSending(true);setSendNotice('');setProgress(null);
  try{
   const r=await fetch('/api/whatsapp/segment',{method:'POST',headers:{'content-type':'application/json','X-GymOS-Tenant':owner},body:JSON.stringify({branch,segment,text,confirmLarge:confirmedLarge})});
   const d=await r.json().catch(()=>({})) as {ok?:boolean;status?:string;batch?:string;queued?:number;recipients?:number;remaining?:number;error?:string};
   if(!r.ok||!d.ok){setSendNotice(sendError(d));return;}
   setConfirming(false);setConfirmedLarge(false);
   setSendNotice(d.status==='duplicate'
    ? t('الرسالة دي اتحطت في قائمة الإرسال النهارده سابقًا، ولن تُرسل مرة أخرى.','This message is already queued today, so it will not be sent twice.')
    : t(`اتحطت ${arabicCount(d.queued??0,arabicForms.message)} في قائمة الإرسال من ${arabicCount(d.recipients??0,arabicForms.member)}. هتتبعت واحدة واحدة من رقم الكلوب.`,`${d.queued??0} messages queued for ${d.recipients??0} members. They go out one at a time from the club number.`));
   if(d.batch)await watch(d.batch);
  }catch{setSendNotice(t('تعذر الاتصال بالخادم. جرّب تاني.','Could not reach the server. Try again.'));}
  finally{if(!cancelled.current)setSending(false);}
 }
 return <section className="card">
  <h2>{t('تقسيم الأعضاء والرسايل','Member segments and messages')}</h2>
  <p className="small">{t('اختر الشريحة، وأرسل الرسالة نفسها لكل واحد فيها. اللي من غير نوع مسجل ليه شريحته لوحده، ومش بيتحسب رجال ولا نساء.','Pick a segment and send the same message to each member in it. Members with no recorded gender keep their own segment and are never counted as men or women.')}</p>
  <div className="segment-filters" aria-label={t('الشرائح','Segments')}>{SEGMENTS.map(key=><button key={key} type="button" aria-pressed={segment===key} onClick={()=>pick(key)}>{t(segmentLabels[key].ar,segmentLabels[key].en)} <b>{counts[key]}</b></button>)}</div>
  {notice&&<p className="operation-notice" role="status">{notice}</p>}
  <label>{t('نص الرسالة','Message text')}<textarea value={text} onChange={e=>setText(e.target.value)} rows={3} maxLength={900} placeholder={t('مثال: أهلًا {name}، فيه عرض تجديد الشهر ده.','For example: Hi {name}, there is a renewal offer this month.')}/></label>
  <p className="small">{t('اكتب {name} لو عايز اسم كل عضو يظهر في رسالته.','Write {name} to put each member’s first name in their own message.')}</p>
  <div className="form-row">
   <button type="button" className="button primary" disabled={!current||!text.trim()} onClick={open}>{t('افتح واتساب للعضو الحالي','Open WhatsApp for this member')}</button>
   <button type="button" className="button secondary" disabled={!chosen.length} onClick={()=>void copy()}>{t('نسخ أرقام الشريحة','Copy segment numbers')}</button>
  </div>
  <div className="form-row">
   <button type="button" className="button primary" disabled={!text.trim()||!reachable.length||sending} onClick={()=>{setConfirming(true);setSendNotice('');setProgress(null);}}>{t('أرسل إلى الشريحة كاملة','Send to the whole segment')}</button>
  </div>
  {confirming&&<div className="segment-send" role="group" aria-label={t('تأكيد إرسال الشريحة','Confirm segment send')}>
   <p><b>{t(`هتتبعت رسالة واحدة لـ ${arabicCount(reachable.length,arabicForms.member)} في شريحة ${segmentLabels[segment].ar}.`,`One message will go to ${reachable.length} members in the ${segmentLabels[segment].en} segment.`)}</b></p>
   <p className="small">{t('الإرسال بيتم من رقم واتساب الكلوب نفسه، وواتساب مش بيعترف بالطريقة دي رسميًا، فممكن يحظر الرقم لو الرسايل كتير أو الأعضاء عملوا بلوك. الرسالة مش بتوصل لحد قافل واتساب أو طالب وقف الرسايل.','This goes out from the club’s own WhatsApp number. WhatsApp does not officially support this method, so the number can be banned if a lot is sent or members block it. Members with WhatsApp switched off, or who asked to stop messages, are skipped.')}</p>
   {large&&<label className="checkbox"><input type="checkbox" checked={confirmedLarge} onChange={e=>setConfirmedLarge(e.target.checked)}/><span>{t('أؤكد الإرسال لأكتر من 50 عضو في مرة واحدة.','I confirm sending to more than 50 members at once.')}</span></label>}
   <div className="segment-send-actions">
    <button type="button" className="button primary" disabled={sending||(large&&!confirmedLarge)} onClick={()=>void send()}>{sending?t('جاري التحضير…','Preparing…'):t('تأكيد الإرسال','Confirm send')}</button>
    <button type="button" className="button secondary" disabled={sending} onClick={()=>{setConfirming(false);setConfirmedLarge(false);}}>{t('إلغاء','Cancel')}</button>
   </div>
  </div>}
  {sendNotice&&<p className="operation-notice" role="status">{sendNotice}</p>}
  {progress&&<p className="small" role="status">{t(`اتبعت ${progress.sent} من ${progress.total}`,`Sent ${progress.sent} of ${progress.total}`)}{progress.failed>0?t(` · فشل ${progress.failed}`,` · ${progress.failed} failed`):''}{progress.pending+progress.sending>0?t(' · في الطابور',' · still in the queue'):''}</p>}
  {reachable.length>0
   ? <p>{t('الشريحة فيها','Segment has')} <b>{chosen.length}</b> {t('عضو، منهم','members, of whom')} <b>{reachable.length}</b> {t('لهم رقم واتساب. العضو الحالي:','have a WhatsApp number. Current member:')} <b>{current?.name}</b> ({position+1}/{reachable.length})</p>
   : <p className="muted small">{t('لا يوجد أعضاء بأرقام في هذه الشريحة.','No members with numbers in this segment.')}</p>}
  <div className="table-scroll table-stack" tabIndex={0} role="region" aria-label={t('جدول قابل للتمرير','Scrollable table')}>
   <table><thead><tr><th>{t('العضو','Member')}</th><th>{t('الهاتف','Phone')}</th><th>{t('واتساب','WhatsApp')}</th></tr></thead>
    <tbody>{chosen.slice(0,50).map(m=><tr key={m.id}><td data-label={t('العضو','Member')}>{m.name}</td><td dir="ltr" data-label={t('الهاتف','Phone')}>{displayMemberPhone(m.phone)||'—'}</td><td data-label={t('واتساب','WhatsApp')}>{hasNumber(m)?t('متاح','Available'):t('مش متاح','Not available')}</td></tr>)}</tbody>
   </table>
  </div>
 </section>;
}
