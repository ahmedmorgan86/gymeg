'use client';
import {useState} from 'react';
import type {GymState} from './lib/domain';
import {SEGMENTS,segmentCounts,segmentLabels,segmentMembers,segmentMessage,segmentPhones,type Segment} from './lib/segments';

/** Gender segmentation and a group message that goes out one member at a time.
 *  The club can see how many men, women and unrecorded members it has, take one of those
 *  groups, and send the same text to each of them through WhatsApp without a bulk-send
 *  account, which is what the club actually has today. */
export default function SegmentsPanel({state:s,branch,ar}:{state:GymState;branch:string;ar:boolean}){
 const t=(a:string,e:string)=>ar?a:e;
 const [segment,setSegment]=useState<Segment>('all');
 const [text,setText]=useState('');
 const [index,setIndex]=useState(0);
 const [notice,setNotice]=useState('');
 const members=s.members.filter(m=>m.branch===branch&&!m.archived&&!m.demo);
 const counts=segmentCounts(members);
 const chosen=segmentMembers(members,segment);
 const hasNumber=(m:{phone?:string})=>(m.phone??'').replace(/[^0-9]/g,'').length>=8;
 const reachable=chosen.filter(hasNumber);
 const position=Math.min(index,Math.max(reachable.length-1,0));
 const current=reachable[position];
 function pick(next:Segment){setSegment(next);setIndex(0);setNotice('');}
 function open(){
  if(!current||!text.trim())return;
  const digits=(current.phone??'').replace(/[^0-9]/g,'');
  const message=segmentMessage(text,current);
  window.open(`https://wa.me/${digits}?text=${encodeURIComponent(message)}`,'_blank','noopener,noreferrer');
  setNotice(t(`تم فتح واتساب على رقم ${current.name}.`,`Opened WhatsApp for ${current.name}.`));
  setIndex(Math.min(position+1,reachable.length-1));
 }
 async function copy(){
  const phones=segmentPhones(chosen);
  try{
   await navigator.clipboard.writeText(phones.join('\n'));
   setNotice(t(`تم نسخ ${phones.length} رقم من الشريحة.`,`Copied ${phones.length} numbers from the segment.`));
  }catch{
   setNotice(t('المتصفح منع النسخ. افتح الأعضاء واحد واحد من الزرار.','The browser blocked copying. Use the WhatsApp button member by member.'));
  }
 }
 return <section className="card">
  <h2>{t('تقسيم الأعضاء والرسايل','Member segments and messages')}</h2>
  <p className="small">{t('اختار الشريحة، وابعت نفس الرسالة لكل واحد فيها. اللي من غير نوع مسجل ليه شريحته لوحده، ومش بيتحسب رجال ولا نساء.','Pick a segment and send the same message to each member in it. Members with no recorded gender keep their own segment and are never counted as men or women.')}</p>
  <div className="segment-filters" aria-label={t('الشرائح','Segments')}>{SEGMENTS.map(key=><button key={key} type="button" aria-pressed={segment===key} onClick={()=>pick(key)}>{t(segmentLabels[key].ar,segmentLabels[key].en)} <b>{counts[key]}</b></button>)}</div>
  {notice&&<p className="operation-notice" role="status">{notice}</p>}
  <label>{t('نص الرسالة','Message text')}<textarea value={text} onChange={e=>setText(e.target.value)} rows={3} maxLength={900} placeholder={t('مثال: أهلًا {name}، فيه عرض تجديد الشهر ده.','For example: Hi {name}, there is a renewal offer this month.')}/></label>
  <p className="small">{t('اكتب {name} لو عايز اسم كل عضو يظهر في رسالته.','Write {name} to put each member’s first name in their own message.')}</p>
  <div className="form-row">
   <button type="button" className="button primary" disabled={!current||!text.trim()} onClick={open}>{t('افتح واتساب للعضو الحالي','Open WhatsApp for this member')}</button>
   <button type="button" className="button secondary" disabled={!chosen.length} onClick={()=>void copy()}>{t('نسخ أرقام الشريحة','Copy segment numbers')}</button>
  </div>
  {reachable.length>0
   ? <p>{t('الشريحة فيها','Segment has')} <b>{chosen.length}</b> {t('عضو، منهم','members, of whom')} <b>{reachable.length}</b> {t('لهم رقم واتساب. العضو الحالي:','have a WhatsApp number. Current member:')} <b>{current?.name}</b> ({position+1}/{reachable.length})</p>
   : <p className="muted small">{t('مفيش أعضاء بأرقام في الشريحة دي.','No members with numbers in this segment.')}</p>}
  <div className="table-scroll" tabIndex={0} role="region" aria-label={t('جدول قابل للتمرير','Scrollable table')}>
   <table><thead><tr><th>{t('العضو','Member')}</th><th>{t('الهاتف','Phone')}</th><th>{t('واتساب','WhatsApp')}</th></tr></thead>
    <tbody>{chosen.slice(0,50).map(m=><tr key={m.id}><td>{m.name}</td><td dir="ltr">{m.phone||'—'}</td><td>{hasNumber(m)?t('متاح','Available'):t('مش متاح','Not available')}</td></tr>)}</tbody>
   </table>
  </div>
 </section>;
}
