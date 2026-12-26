"use client";
import {useEffect,useState} from 'react';
import type {Event} from './lib/domain';
import {displayDateTime} from './lib/display-date'
const technicalId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const displayActor=(actor:string)=>technicalId.test(actor)?'':actor;
export default function ActivityLog({owner,branch,ar,label,canExport=false}:{owner:string;branch:string;ar:boolean;label:(kind:string)=>string;canExport?:boolean}){
 const [events,setEvents]=useState<Event[]>([]),[more,setMore]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{const controller=new AbortController();fetch('/api/activity?branch='+encodeURIComponent(branch),{headers:{'X-GymOS-Tenant':owner},cache:'no-store',signal:controller.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json();setEvents(d.events);setMore(d.more);setError(false);}).catch(()=>{if(!controller.signal.aborted)setError(true);});return()=>controller.abort();},[owner,branch]);
 async function older(){setBusy(true);try{const last=events.at(-1);const r=await fetch('/api/activity?'+new URLSearchParams({branch,at:last!.at,id:last!.id}),{headers:{'X-GymOS-Tenant':owner},cache:'no-store'});if(!r.ok)throw Error();const d=await r.json();setEvents(previous=>[...previous,...d.events]);setMore(d.more);setError(false);}catch{setError(true);}finally{setBusy(false);}}
 return <section className="card activity-list"><h2>{ar?'سجل النشاط والأرشيف':'Activity & archive'}</h2><p>{ar?'سجل تشغيلي محفوظ؛ ليس شهادة تدقيق مستقلة.':'Retained operational history; not an independently attested audit ledger.'}</p>{events.map(e=><div className="activity-row" key={e.id}><div><b>{label(e.kind)}</b><span>{displayActor(e.actor)}{e.detail?(displayActor(e.actor)?' · ':'')+e.detail:''}</span></div><time>{displayDateTime(e.at,ar,'Africa/Cairo')}</time></div>)}{error&&<p role="alert">{ar?'تعذر تحميل السجل. حدّث الصفحة.':'History could not load. Refresh the page.'}</p>}{!events.length&&!error&&<p>{ar?'لا توجد أحداث محفوظة بعد.':'No saved events yet.'}</p>}{more&&<button className="button secondary" disabled={busy} onClick={()=>void older()}>{busy?(ar?'جارٍ التحميل…':'Loading…'):(ar?'عرض أحداث أقدم':'Load older events')}</button>}
 {/* Exporting the log is the paid extra; reading it on screen is not. On a plan without it the button
     stays visible and explains the upgrade, the same way every other locked feature does. */}
 {canExport?<a className="button secondary" style={{marginInlineStart:8}} href={'/api/activity/export?'+new URLSearchParams({owner,branch,lang:ar?'ar':'en'}).toString()} download>{ar?'تنزيل CSV':'Download CSV'}</a>:<a className="button secondary" style={{marginInlineStart:8}} href="/clubs">{ar?'تصدير السجل في باقة الاحترافية — ترقية':'Exporting the log is in Pro — upgrade'}</a>}</section>;
}
