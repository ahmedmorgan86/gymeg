'use client';
import {useEffect,useState} from 'react';

/**
 * The owner's maintenance switch.
 *
 * On: visitors, members, reception and coaches get the maintenance page and a 503 with a Retry-After;
 * the owner keeps the console so they can turn it back off. The flag is read through a five second
 * cache, so the card says the change takes a moment instead of pretending it is instant.
 */
export default function MaintenanceSwitch({ar}:{ar:boolean}){
  const t=(a:string,b:string)=>ar?a:b;
  const [state,setState]=useState<{on:boolean;since:string|null}|null>(null);
  const [confirming,setConfirming]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [note,setNote]=useState('');
  // A non-owner is refused by the route; the card then renders nothing instead of an error the
  // person cannot act on.
  const [hidden,setHidden]=useState(false);
  const load=async()=>{
    try{
      const r=await fetch('/api/maintenance',{cache:'no-store'});
      if(r.status===403||r.status===401){setHidden(true);return;}
      if(r.ok)setState(await r.json());
    }catch{}
  };
  useEffect(()=>{void load();},[]);
  const apply=async(on:boolean)=>{
    setBusy(true);setError('');setNote('');
    try{
      const r=await fetch('/api/maintenance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({on})});
      if(!r.ok)throw new Error(String(r.status));
      await load();
      setConfirming(false);
      setNote(t('اتغيّر. التنفيذ بياخد لحد ٥ ثواني على كل السيرفرات.','Changed. It reaches every server within five seconds.'));
    }catch{setError(t('تعذر تغيير الوضع. حاول تاني.','Could not change the mode. Try again.'));}
    finally{setBusy(false);}
  };
  const since=state?.since?new Date(state.since):null;
  const sinceText=since?new Intl.DateTimeFormat(ar?'ar-EG':'en-GB',{timeZone:'Africa/Cairo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(since):'';
  if(hidden)return null;
  return <details className="card" id="console-maintenance-panel"><summary>{t('وضع الصيانة','Maintenance mode')}</summary>
    <p style={{marginTop:8}}>{t('يقفل الموقع للزوار والأعضاء والموظفين، ويسيبك إنت داخل عشان ترجّعه.','Closes the site to visitors, members and staff, and keeps you in so you can turn it back off.')}</p>
    {state===null?<p role="status">{t('بنجيب الحالة…','Loading the current state…')}</p>:state.on
      ?<p role="status"><b>{t('شغالة من','On since')} {sinceText}</b> · <button type="button" className="button secondary" disabled={busy} onClick={()=>void apply(false)}>{t('إطفاء','Turn off')}</button></p>
      :<p role="status">{t('مقفولة.','Off.')} {confirming
        ?<><b>{t('هتقفل الموقع للزوار والأعضاء والموظفين. متأكد؟','This closes the site to visitors, members and staff. Are you sure?')}</b>{' '}
          <button type="button" className="button primary" disabled={busy} onClick={()=>void apply(true)}>{t('أيوة، شغّلها','Yes, turn it on')}</button>{' '}
          <button type="button" className="button secondary" disabled={busy} onClick={()=>setConfirming(false)}>{t('إلغاء','Cancel')}</button></>
        :<button type="button" className="button secondary" disabled={busy} onClick={()=>setConfirming(true)}>{t('تشغيل','Turn on')}</button>}</p>}
    {note&&<p role="status">{note}</p>}
    {error&&<p role="alert" style={{color:'#cc8c91'}}>{error}</p>}
  </details>;
}
