'use client';
import ConfirmButton from '../components/ui/confirm-button';
import {useCallback,useEffect,useMemo,useState} from 'react';
import styles from './sales-panel.module.css';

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
    noLine:'لا يوجد رقم مربوط للمبيعات — اربط الرقم الذي تريد أن تخرج منه الرسائل',
    leads:'الليدز',list:'قائمة الأندية',start:'ابدأ المتابعة',pause:'وقّف المتابعة',
    startNeedsLine:'لازم تربط رقم الأول',
    promise:'لا يُرسل أي شيء تلقائيًا. المتابعة مش بتشتغل غير لما تضغط «ابدأ المتابعة»، والرسالة الأولى مش بتتبعت من هنا خالص.',
    unknown:'مش متأكد إنها وصلت',retry:'أعد المحاولة',
    retryWarn:'لو الرسالة وصلت فعلًا، إعادة المحاولة هتبعتها تاني. افتح المحادثة الأول لو ينفع.',
    sent:'اتبعتت',queued:'في الطابور',notSent:'مبعتتش',
    blind:(n:number)=>n+' رقم كتبوا الأسبوع ده ومش في القائمة',
    empty:'لا توجد ليدز بعد',
    ignoredNote:'الرسايل من أرقام مش في القائمة مش بتتحفظ، الرقم ده للعد بس.',
    loadFailed:'تعذّر تحميل المكتب الآن. حاول مرة أخرى بعد قليل.',
    tryAgain:'حاول تاني',
    positions:['الأولى','التانية','التالتة'] as string[],
    colGym:'النادي',colStatus:'الحالة',colMessages:'الرسايل',
    showMessages:'اعرض الرسايل',hideMessages:'اقفل الرسايل',
    nextStep:'الخطوة الجاية',noNext:'لا توجد خطوة تالية',
    stepFollowup:'متابعة',stepFinal:'آخر رسالة',
    messagesTitle:'الرسايل اللي هتتبعت',
    messagesNote:'دي نفس الكلمات بالحرف اللي بتتبعت للأندية، بالعربي. لا تُرسل نسخة إنجليزية.',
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
    <main dir={lang==='ar'?'rtl':'ltr'} className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <strong>{t.title}</strong>
          <a href="/platform" className={styles.back}>{t.platform}</a>
        </div>
        <button onClick={()=>setLang(lang==='ar'?'en':'ar')} className={styles.langButton}>{lang==='ar'?'English':'العربية'}</button>
      </header>

      <div className={styles.container}>
        {failed?(
          <div className={styles.alert}>
            <span>{t.loadFailed}</span>
            <button onClick={()=>void load()} className={styles.button+' '+styles.secondary}>{t.tryAgain}</button>
          </div>
        ):null}

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>{t.line}</h2>
          {connected?(
            <div className={styles.lineRow}>
              <span className={styles.muted} dir="ltr">{session?.connected_phone??'CONNECTED'}</span>
              <ConfirmButton question="تفصل خط المبيعات؟" detail="الإرسال من الخط بيقف لحد ما تربطه تاني." irreversible confirmLabel="افصل الرقم"  disabled={busy!==''} className={styles.button+' '+styles.secondary} onConfirm={()=>post('/api/sales/session',{action:'disconnect'},'disconnect')}>{t.disconnect}</ConfirmButton>
            </div>
          ):(
            <div>
              <p className={styles.muted}>{t.noLine}</p>
              <div className={styles.lineRow} style={{marginTop:10}}>
                <input value={phone} onChange={(e)=>setPhone(e.target.value)} placeholder="01097905455" aria-label={t.line} dir="ltr" className={styles.input} />
                <ConfirmButton question={phone.trim()?"تربط خط المبيعات برقم "+phone.trim()+"؟":"اكتب الرقم اللي الرسايل هتطلع منه، وبعدين اربطه"} detail="الرسايل هتطلع من الرقم ده." confirmLabel="اربط الرقم"  disabled={busy!==''} className={styles.button+' '+styles.primary} onConfirm={()=>post('/api/sales/session',{action:'connect',phone},'connect')}>{t.connect}</ConfirmButton>
                {session?.pairing_code?<span className={styles.startReason} dir="ltr">{String(session.pairing_code)}</span>:null}
              </div>
            </div>
          )}
          <p className={styles.muted} style={{marginTop:10}}>{t.ignoredNote} {t.blind(desk?.ignoredWeek??0)}</p>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>{t.leads} ({desk?.leads.length??0})</h2>
          {desk?.leads.length?(
            <div>
              {desk.leads.map((lead)=>(
                <div key={lead.id} className={styles.leadItem}>
                  <div className={styles.leadTop}>
                    <span className={styles.leadName}>{lead.contact_name||lead.display_phone}</span>
                    <span className={styles.muted}>{dateOf(lead.last_message_at)}</span>
                  </div>
                  <p className={styles.leadBody}>{lead.last_body_preview}</p>
                  <div className={styles.leadActions}>
                    {['interested','not_interested','signed_up'].map((status)=>(
                      <ConfirmButton question={"تنقل العميل "+(lead.contact_name||lead.display_phone)+" للحالة "+status+"؟"} detail="الحالة الجديدة بتتسجل على العميل في السجل." confirmLabel="غيّر الحالة"  key={status} disabled={busy!==''} className={styles.tinyButton} onConfirm={()=>post('/api/sales/lead',{leadId:lead.id,status},'lead-'+status)}>{status.replace('_',' ')}</ConfirmButton>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ):<p className={styles.muted}>{t.empty}</p>}
        </section>

        <section className={styles.card}>
          <p className={styles.note}>{t.promise}</p>
          <div className={styles.sectionHead} style={{marginTop:14}}>
            <h2 className={styles.cardTitle} style={{marginBottom:0}}>{t.list} ({groups.length})</h2>
            <div className={styles.headActions}>
              <ConfirmButton question={running?"توقف متابعة المبيعات؟":"تشغّل متابعة المبيعات؟"} detail={running?"لا تُرسل رسالة جديدة حتى تعيد تشغيلها.":"الرسايل المستحقة هتتبعت من خط المبيعات."} confirmLabel={running?"وقّف":"ابدأ"}
                disabled={startDisabled}
                aria-disabled={startDisabled}
                aria-describedby={startDisabled&&!running?'start-reason':undefined}
                className={styles.startButton}
               onConfirm={()=>post('/api/sales/settings',{enabled:!running},'toggle')}>
                {running?t.pause:t.start}
              </ConfirmButton>
              {startDisabled&&!running?<span id="start-reason" className={styles.startReason}>{t.startNeedsLine}</span>:null}
            </div>
          </div>

          <div className={styles.gridHead} aria-hidden="true">
            <span>{t.colGym}</span>
            <span>{t.positions[0]}</span>
            <span>{t.positions[1]}</span>
            <span>{t.positions[2]}</span>
            <span>{t.colStatus}</span>
            <span>{t.colMessages}</span>
          </div>

          {groups.map(({contact,sends})=>{
            const broken=sends.filter((s)=>s.outbox_status==='unknown'||s.outbox_status==='failed');
            const lastPosition=sends.reduce((max,s)=>Math.max(max,s.position),0)||contact.seeded_positions||0;
            const nextPosition=Math.min(3,lastPosition+1);
            const expanded=open===contact.id;
            return (
              <div key={contact.id} className={styles.gymRow}>
                <div className={styles.rowGrid}>
                  <div>
                    <div className={styles.gymName}>{contact.gym_name}</div>
                    <div className={styles.gymPhone}>{contact.phone_e164}</div>
                  </div>
                  {[1,2,3].map((position)=>{
                    const send=sends.find((s)=>s.position===position);
                    const status=send?.outbox_status??(send?'seeded':null);
                    const label=status==='sent'?t.sent:status==='pending'||status==='sending'?t.queued:status==='unknown'||status==='failed'?t.unknown:status==='cancelled'?t.notSent:null;
                    const isBroken=status==='unknown'||status==='failed';
                    return (
                      <div key={position} className={styles.cell}>
                        <span className={styles.cellLabel}>{t.positions[position-1]}</span>
                        {send?(
                          <span className={isBroken?styles.cellAlert:undefined}>{label??dateOf(send.sent_at??send.created_at)}</span>
                        ):<span className={styles.muted}>—</span>}
                      </div>
                    );
                  })}
                  <div className={styles.cell}>
                    <span className={styles.cellLabel}>{t.colStatus}</span>
                    <span>{stateLabel(contact.state)}</span>
                  </div>
                  <div className={styles.rowEnd}>
                    <button aria-expanded={expanded} onClick={()=>setOpen(expanded?'':contact.id)} className={styles.toggle}>
                      {expanded?t.hideMessages:t.showMessages}
                    </button>
                  </div>
                </div>

                {broken.map((s)=>(
                  <div key={'r'+s.position} className={styles.retryRow}>
                    <ConfirmButton question={"تعيد المحاولة لـ"+(contact.gym_name||contact.phone_e164)+"؟"} detail="لو الرسالة وصلت فعلًا، الإعادة هتبعتها تاني." confirmLabel="أعد المحاولة"  disabled={busy!==''} className={styles.tinyButton} onConfirm={()=>post('/api/sales/retry',{contactId:contact.id,position:s.position},'retry-'+contact.id+'-'+s.position)}>{t.retry}</ConfirmButton>
                    <span style={{marginInlineStart:8}}>{t.retryWarn}</span>
                  </div>
                ))}

                {expanded?(
                  <div className={styles.messages}>
                    <div className={styles.nextStep}>
                      {t.nextStep}: {lastPosition>=3?t.noNext:`${t.positions[nextPosition-1]} — ${stepLabel(nextPosition)}`}
                    </div>
                    <div className={styles.bodyLabel}>{t.messagesTitle}</div>
                    {[2,3].map((position)=>(
                      <div key={position} style={{marginTop:10}}>
                        <div className={styles.bodyLabel}>{t.positions[position-1]} — {stepLabel(position)}</div>
                        <p dir="rtl" lang="ar" className={styles.body}>{copyFor(position)??'—'}</p>
                      </div>
                    ))}
                    <p className={styles.muted} style={{marginTop:10}}>{t.messagesNote}</p>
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
