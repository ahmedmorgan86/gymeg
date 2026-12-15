'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';

type Send={position:number;kind:string;sent_at:string|null;created_at:string;evidence:string;outbox_status:string|null;outbox_error:string|null};
type Contact={id:string;gym_name:string;phone_e164:string;state:string;seeded_positions:number};
type Lead={id:string;display_phone:string;contact_name:string;status:string;unread_count:number;first_message_at:string;last_message_at:string;last_body_preview:string};
type Desk={
  settings:{enabled:boolean;daily_cap:number;last_tick_at:string|null}|null;
  session:Record<string,unknown>|null;
  contacts:Array<Contact&Partial<Send>>;
  leads:Lead[];
  messages:Array<{lead_id:string;direction:string;body:string;created_at:string}>;
  ignoredWeek:number;
  copy?:{followup:string;final:string};
};

const L={
  ar:{
    title:'مكتب مبيعات الأندية',platform:'لوحة المنصة',line:'خط الواتساب',connect:'اربط رقم',disconnect:'افصل الرقم',
    noLine:'مفيش رقم مربوط للمبيعات — اربط الرقم اللي عايز الرسايل تطلع منه',
    leads:'الليدز',list:'قائمة الأندية',start:'ابدأ المتابعة',pause:'وقّف المتابعة',
    startNeedsLine:'لازم تربط رقم الأول',
    promise:'مفيش أي حاجة بتتبعت لوحدها. المتابعة مش بتشتغل غير لما تضغط «ابدأ المتابعة»، والرسالة الأولى مش بتتبعت من هنا خالص.',
    unknown:'مش متأكد إنها وصلت',retry:'أعد المحاولة',
    retryWarn:'لو الرسالة وصلت فعلًا، إعادة المحاولة هتبعتها تاني. افتح المحادثة الأول لو ينفع.',
    sent:'اتبعتت',queued:'في الطابور',notSent:'مبعتتش',
    blind:(n:number)=>n+' رقم كتبوا الأسبوع ده ومش في القائمة',
    empty:'مفيش ليدز لسه',
    ignoredNote:'الرسايل من أرقام مش في القائمة مش بتتحفظ، الرقم ده للعد بس.',
    loadFailed:'مش قادرين نحمّل المكتب دلوقتي. جرّب تاني بعد شوية.',
    tryAgain:'حاول تاني',
    positions:['الأولى','التانية','التالتة'] as string[],
    colGym:'النادي',colStatus:'الحالة',colMessages:'الرسايل',
    showMessages:'اعرض الرسايل',hideMessages:'اقفل الرسايل',
    nextStep:'الخطوة الجاية',noNext:'مفيش خطوة جاية',
    stepFollowup:'متابعة',stepFinal:'آخر رسالة',
    messagesTitle:'الرسايل اللي هتتبعت',
    messagesNote:'دي نفس الكلمات بالحرف اللي بتتبعت للأندية، بالعربي. مفيش نسخة إنجليزية بتتبعت.',
    stateActive:'شغال',stateReplied:'رد',stateStopped:'طلب وقف',stateDeclined:'رفض',stateSignedUp:'اشترك',
  },
  en:{
    title:'Gym outreach desk',platform:'Platform dashboard',line:'WhatsApp line',connect:'Connect a number',disconnect:'Disconnect',
    noLine:'No sales line is connected. Connect the number the messages should come from.',
    leads:'Leads',list:'The gyms',start:'Start the cadence',pause:'Pause',
    startNeedsLine:'Connect a number first',
    promise:'Nothing is sent automatically. The cadence only runs after you press Start, and it never sends a first message.',
    unknown:'Not confirmed',retry:'Retry',
    retryWarn:'If the message did arrive, retrying sends it again. Open the conversation first if you can.',
    sent:'Sent',queued:'Queued',notSent:'Not sent',
    blind:(n:number)=>n+' numbers wrote this week that are not on the list',
    empty:'No leads yet',
    ignoredNote:'Messages from numbers not on the list are not stored; that count is the only trace.',
    loadFailed:'The desk cannot load right now. Try again in a moment.',
    tryAgain:'Try again',
    positions:['First','Second','Third'] as string[],
    colGym:'Gym',colStatus:'Status',colMessages:'Messages',
    showMessages:'Show messages',hideMessages:'Hide messages',
    nextStep:'Next step',noNext:'No further step',
    stepFollowup:'Follow-up',stepFinal:'Final message',
    messagesTitle:'The messages that will be sent',
    messagesNote:'These are the exact words a gym receives, in Arabic. No English version is ever sent.',
    stateActive:'Active',stateReplied:'Replied',stateStopped:'Asked to stop',stateDeclined:'Declined',stateSignedUp:'Signed up',
  },
};

const dateOf=(value:string|null|undefined)=>{
  if(!value)return '—';
  const d=new Date(value);
  if(Number.isNaN(d.getTime()))return '—';
  return d.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
};

const GRID='md:grid md:grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))_minmax(0,0.9fr)_auto] md:items-start md:gap-2';

export default function SalesPanel(){
  const [lang,setLang]=useState<'ar'|'en'>('ar');
  const [desk,setDesk]=useState<Desk|null>(null);
  const [failed,setFailed]=useState(false);
  const [busy,setBusy]=useState('');
  const [phone,setPhone]=useState('');
  const [open,setOpen]=useState<string>('');
  const t=L[lang];

  const load=useCallback(async()=>{
    try{
      const res=await fetch('/api/sales',{cache:'no-store'});
      const body=await res.json().catch(()=>({}));
      if(!res.ok){
        // The code stays in the console for whoever is debugging; the page never prints it.
        console.error('[sales desk]',res.status,body?.error??'unavailable');
        setFailed(true);setDesk(null);return;
      }
      setFailed(false);setDesk(body as Desk);
    }catch(error){
      console.error('[sales desk]',error);
      setFailed(true);
    }
  },[]);
  // The first read is a fetch; the state it sets lands after the await, as workspace.tsx does.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{void load();},[load]);

  const post=useCallback(async(path:string,body:Record<string,unknown>,tag:string)=>{
    setBusy(tag);
    try{
      const res=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      const data=await res.json().catch(()=>({}));
      if(!res.ok)console.error('[sales desk]',path,res.status,data?.error??'unavailable');
      await load();
    }catch(error){console.error('[sales desk]',path,error);setFailed(true);}
    finally{setBusy('');}
  },[load]);

  const groups=useMemo(()=>{
    const map=new Map<string,{contact:Contact;sends:Send[]}>();
    for(const row of desk?.contacts??[]){
      const entry=map.get(row.id)??{contact:row as Contact,sends:[]};
      if(typeof row.position==='number')entry.sends.push(row as Send);
      map.set(row.id,entry);
    }
    return [...map.values()]
      .map((g)=>({contact:g.contact,sends:g.sends.slice().sort((a,b)=>a.position-b.position)}))
      .sort((a,b)=>a.contact.gym_name.localeCompare(b.contact.gym_name));
  },[desk]);

  const stateLabel=(state:string)=>{
    const key=('state'+state.replace(/(^|_)(\w)/g,(_m,_p,c:string)=>c.toUpperCase())) as keyof typeof t;
    const value=t[key];
    return typeof value==='string'?value:state;
  };
  const stepLabel=(position:number)=>position>=3?t.stepFinal:t.stepFollowup;
  const copyFor=(position:number)=>position>=3?desk?.copy?.final:desk?.copy?.followup;

  const session=desk?.session as {status?:string;connected_phone?:string|null;pairing_code?:string|null}|null|undefined;
  const connected=session?.status==='CONNECTED';
  const running=Boolean(desk?.settings?.enabled);
  const startDisabled=busy!==''||(!running&&!connected);

  return (
    <main dir={lang==='ar'?'rtl':'ltr'} className="min-h-screen bg-white text-sm text-gray-900">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="font-semibold">{t.title}</span>
            <a href="/platform" className="text-xs text-violet-700 underline">{t.platform}</a>
          </div>
          <button onClick={()=>setLang(lang==='ar'?'en':'ar')} className="rounded border px-3 py-1">{lang==='ar'?'English':'العربية'}</button>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-6">
        {failed?(
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
            <span>{t.loadFailed}</span>
            <button onClick={()=>void load()} className="rounded border border-amber-400 px-3 py-1">{t.tryAgain}</button>
          </div>
        ):null}

        <section className="mb-6 rounded-lg border p-4">
          <h2 className="mb-2 font-semibold">{t.line}</h2>
          {connected?(
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded bg-emerald-50 px-2 py-1 text-emerald-700" dir="ltr">{session?.connected_phone??'CONNECTED'}</span>
              <button disabled={busy!==''} onClick={()=>post('/api/sales/session',{action:'disconnect'},'disconnect')} className="rounded border px-3 py-1">{t.disconnect}</button>
            </div>
          ):(
            <div className="flex flex-col gap-2">
              <p className="text-gray-600">{t.noLine}</p>
              <div className="flex flex-wrap items-center gap-2">
                <input value={phone} onChange={(e)=>setPhone(e.target.value)} placeholder="01097905455" aria-label={t.line} dir="ltr" className="w-48 rounded border px-2 py-1" />
                <button disabled={busy!==''} onClick={()=>post('/api/sales/session',{action:'connect',phone},'connect')} className="rounded bg-violet-700 px-3 py-1 text-white">{t.connect}</button>
                {session?.pairing_code?<span className="rounded bg-amber-50 px-2 py-1 text-amber-800" dir="ltr">{String(session.pairing_code)}</span>:null}
              </div>
            </div>
          )}
          <p className="mt-3 text-xs text-gray-500">{t.ignoredNote} {t.blind(desk?.ignoredWeek??0)}</p>
        </section>

        <section className="mb-6 rounded-lg border p-4">
          <h2 className="mb-2 font-semibold">{t.leads} ({desk?.leads.length??0})</h2>
          {desk?.leads.length?(
            <ul className="flex flex-col gap-2">
              {desk.leads.map((lead)=>(
                <li key={lead.id} className="rounded border p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{lead.contact_name||lead.display_phone}</span>
                    <span className="text-xs text-gray-500">{dateOf(lead.last_message_at)}</span>
                  </div>
                  <p className="mt-1 text-gray-700">{lead.last_body_preview}</p>
                  <div className="mt-2 flex gap-2">
                    {['interested','not_interested','signed_up'].map((status)=>(
                      <button key={status} disabled={busy!==''} onClick={()=>post('/api/sales/lead',{leadId:lead.id,status},'lead-'+status)} className="rounded border px-2 py-0.5 text-xs">{status.replace('_',' ')}</button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ):<p className="text-gray-500">{t.empty}</p>}
        </section>

        <section className="rounded-lg border p-4">
          <p className="mb-2 rounded bg-gray-50 px-3 py-2 text-xs text-gray-700">{t.promise}</p>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{t.list} ({groups.length})</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                disabled={startDisabled}
                aria-disabled={startDisabled}
                aria-describedby={startDisabled&&!running?'start-reason':undefined}
                onClick={()=>post('/api/sales/settings',{enabled:!running},'toggle')}
                className={'rounded-md border px-4 py-2 font-medium shadow-sm '+(startDisabled
                  ?'cursor-not-allowed border-gray-300 bg-gray-200 text-gray-500'
                  :running?'border-gray-700 bg-gray-700 text-white':'border-violet-700 bg-violet-700 text-white')}
              >
                {running?t.pause:t.start}
              </button>
              {startDisabled&&!running?<span id="start-reason" className="text-xs font-medium text-amber-800">{t.startNeedsLine}</span>:null}
            </div>
          </div>

          <div className={'hidden border-b pb-2 text-xs font-semibold text-gray-600 '+GRID}>
            <span>{t.colGym}</span>
            <span>{t.positions[0]}</span>
            <span>{t.positions[1]}</span>
            <span>{t.positions[2]}</span>
            <span>{t.colStatus}</span>
            <span className="md:text-end">{t.colMessages}</span>
          </div>

          {groups.map(({contact,sends})=>{
            const broken=sends.filter((s)=>s.outbox_status==='unknown'||s.outbox_status==='failed');
            const nextPosition=Math.min(3,(sends.reduce((max,s)=>Math.max(max,s.position),0)||contact.seeded_positions||0)+1);
            const expanded=open===contact.id;
            return (
              <div key={contact.id} className="border-b py-3 last:border-b-0">
                <div className={GRID}>
                  <div className="min-w-0">
                    <div className="font-medium">{contact.gym_name}</div>
                    <div className="text-xs text-gray-500" dir="ltr">{contact.phone_e164}</div>
                  </div>
                  {[1,2,3].map((position)=>{
                    const send=sends.find((s)=>s.position===position);
                    const status=send?.outbox_status??(send?'seeded':null);
                    const label=status==='sent'?t.sent:status==='pending'||status==='sending'?t.queued:status==='unknown'||status==='failed'?t.unknown:status==='cancelled'?t.notSent:null;
                    return (
                      <div key={position} className="mt-1 text-xs md:mt-0">
                        <span className="text-gray-500 md:hidden">{t.positions[position-1]}: </span>
                        {send?(
                          <span className={status==='unknown'||status==='failed'?'text-amber-800':'text-gray-800'}>
                            {label??dateOf(send.sent_at??send.created_at)}
                          </span>
                        ):<span className="text-gray-400">—</span>}
                      </div>
                    );
                  })}
                  <div className="mt-1 text-xs md:mt-0">
                    <span className="text-gray-500 md:hidden">{t.colStatus}: </span>
                    <span className="text-gray-800">{stateLabel(contact.state)}</span>
                  </div>
                  <div className="mt-1 md:mt-0 md:text-end">
                    <button
                      aria-expanded={expanded}
                      onClick={()=>setOpen(expanded?'':contact.id)}
                      className="rounded border px-2 py-1 text-xs text-violet-800"
                    >
                      {expanded?t.hideMessages:t.showMessages}
                    </button>
                  </div>
                </div>

                {broken.map((s)=>(
                  <div key={'r'+s.position} className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-900">
                    <button disabled={busy!==''} onClick={()=>post('/api/sales/retry',{contactId:contact.id,position:s.position},'retry-'+contact.id+'-'+s.position)} className="rounded border border-amber-400 px-2 py-0.5">{t.retry}</button>
                    <span className="ms-2">{t.retryWarn}</span>
                  </div>
                ))}

                {expanded?(
                  <div className="mt-3 rounded bg-gray-50 p-3">
                    <div className="mb-2 text-xs font-semibold text-gray-700">
                      {t.nextStep}: {nextPosition<=3?`${t.positions[nextPosition-1]} — ${stepLabel(nextPosition)}`:t.noNext}
                    </div>
                    <div className="mb-1 text-xs font-semibold text-gray-700">{t.messagesTitle}</div>
                    {[2,3].map((position)=>{
                      const body=copyFor(position);
                      return (
                        <div key={position} className="mt-2 rounded border bg-white p-2">
                          <div className="mb-1 text-xs font-medium text-gray-600">{t.positions[position-1]} — {stepLabel(position)}</div>
                          <p dir="rtl" lang="ar" className="whitespace-pre-wrap text-[13px] leading-6 text-gray-900">{body??'—'}</p>
                        </div>
                      );
                    })}
                    <p className="mt-2 text-xs text-gray-500">{t.messagesNote}</p>
                  </div>
                ):null}
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}
