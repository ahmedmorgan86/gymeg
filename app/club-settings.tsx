"use client";
import {UNKNOWN_COUNT} from './lib/packet-omit';
import Image from 'next/image';
import {branchMembers as scopedBranchMembers,clubMembers,scopeLabel} from './lib/member-scope';
import {useEffect,useState} from 'react';
import LogoPicker from './logo-picker';
import MaintenanceSwitch from './maintenance-switch';
import {clubLogoSrc} from './lib/club-logo';
import CopyButton from './copy-button';
import {StatValue} from './stat-value';
import {dayAt,type GymState,type Operation} from './lib/domain';
import type {License} from './lib/licensing';
import {displayDate} from './lib/display-date';
import {refusalFrom,refusalText,licenceStateOf} from './lib/refusal';

type Staff={user_id:string;name:string;role:'owner'|'manager'|'reception'|'coach';branches:string;revoked:number};
export type Licence=License&{writable:boolean;state:string;maintenance:boolean};
type Mutate=(operation:Omit<Operation,'branch'>&{type:string})=>Promise<boolean>;

// The club page opens the settings section: who the club is, what the licence allows,
// how to invite staff, and the two tables that answer "how many people and where".
// Everything here reads from the packet and the team endpoint, so a row only appears
// when the club actually stores that fact.
export default function ClubSettings({state,tenant,license,owner,admin,ar,busy,branch,onBranch,onModal,onUsers,onLanguage,mutate,visitsOmitted}:{
  state:GymState;tenant:string;license:Licence|null;owner:boolean;admin:boolean;ar:boolean;busy:boolean;branch:string;
  onBranch:(id:string)=>void;onModal:(modal:{type:'branch'})=>void;onUsers:()=>void;onLanguage:()=>void;mutate:Mutate;/** The packet left `visits` out: the today column is unknown, never zero. */visitsOmitted?:boolean;
}){
  const t=(a:string,b:string)=>ar?a:b;
  const [nowMs]=useState(()=>Date.now());
  const today=dayAt(new Date(nowMs).toISOString(),state.settings.timezone);
  const num=(value:number)=>new Intl.NumberFormat(ar?'ar-EG-u-nu-latn':'en-GB').format(value);
  const [staff,setStaff]=useState<Staff[]>([]);
  const [staffState,setStaffState]=useState<'idle'|'loading'|'ready'|'failed'>(()=>owner?'loading':'idle');
  const [code,setCode]=useState('');
  const [codeBusy,setCodeBusy]=useState(false);
  const [codeNote,setCodeNote]=useState('');

  useEffect(()=>{
    if(!owner)return;
    const controller=new AbortController();
    let live=true;
    void fetch('/api/team',{headers:{'X-GymOS-Tenant':tenant},cache:'no-store',signal:controller.signal})
      .then(async response=>{if(!response.ok)throw Error();return response.json() as Promise<{staff:Staff[]}>;})
      .then(data=>{if(live){setStaff(data.staff??[]);setStaffState('ready');}})
      .catch(()=>{if(live&&!controller.signal.aborted)setStaffState('failed');});
    return()=>{live=false;controller.abort();};
  },[owner,tenant]);

  async function createCode(){
    setCodeBusy(true);setCodeNote('');
    try{
      const response=await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json','X-GymOS-Tenant':tenant},body:JSON.stringify({action:'invite',role:'reception',branches:[branch]})});
      if(!response.ok){/* A licence refusal is not a connection problem: name it. */const refusal=await refusalFrom(response);setCodeNote(refusal?refusalText(refusal,ar,licenceStateOf(license)):t('تعذر إنشاء الكود؛ راجع الاتصال وحاول مرة أخرى.','Could not create the code; check the connection and try again.'));return;}
      const data=await response.json() as {code?:string};
      if(!data.code)throw Error();
      setCode(data.code);
    }catch{setCodeNote(t('تعذر إنشاء الكود؛ راجع الاتصال وحاول مرة أخرى.','Could not create the code; check the connection and try again.'));}
    finally{setCodeBusy(false);}
  }

  const members=clubMembers(state,{demo:true});
  const activeStaff=staff.filter(person=>!person.revoked);
  const teamCount=staffState==='ready'?activeStaff.length:null;
  const limits=license?.limits??null;
  const planMode=license
    ?license.mode==='trial'?t('تجربة','Trial'):license.mode==='monthly'?t('شهري','Monthly'):license.mode==='annual'?t('سنوي','Annual'):t('دائم','Perpetual')
    :t('غير متاح','Unavailable');
  const planState=license
    ?({active:t('نشط','Active'),pending:t('قيد التفعيل','Pending'),suspended:t('موقوف','Suspended'),expired:t('منتهي','Expired'),scheduled:t('يبدأ لاحقًا','Scheduled'),missingStart:t('بدون تاريخ بداية','No start date')} as Record<string,string>)[license.state]??license.state
    :'—';
  const daysLeft=license?.ends_at?Math.ceil((Date.parse(license.ends_at)-nowMs)/86400000):null;
  const usage=[
    {key:'members',label:t('الأعضاء','Members'),value:members.length,limit:limits?.members??null},
    {key:'branches',label:t('الفروع','Branches'),value:state.branches.length,limit:limits?.branches??null},
    {key:'staff',label:t('الفريق','Team'),value:teamCount,limit:limits?.staff??null}
  ];
  const roleLabel=(role:Staff['role'])=>role==='owner'?t('مالك النادي','Club owner'):role==='manager'?t('مدير النادي','Club manager'):role==='coach'?t('مدرب','Coach'):t('استقبال','Reception');
  const branchNames=(raw:string)=>{
    try{const ids=JSON.parse(raw) as string[];return ids.map(id=>state.branches.find(item=>item.id===id)?.name??id).join('، ');}
    catch{return '';}
  };

  return <div className="club-page">
    <header className="club-page-head">
      <div>
        <span className="eyebrow">{t('إعدادات النادي','CLUB SETTINGS')}</span>
        <h1>{state.settings.name}</h1>
        <p>{t('ناديك وفريقك والتراخيص والفروع في مكان واحد.','Your club, team, licence and branches in one place.')}</p>
      </div>
      <div className="head-actions">
        <button type="button" className="button secondary" disabled={!admin} onClick={()=>onModal({type:'branch'})}>{t('إدارة الفروع','Manage branches')}</button>
        <button type="button" className="button primary" disabled={!owner} onClick={onUsers}>{t('دعوة إلى الفريق','Invite to team')}</button>
      </div>
    </header>

    {owner&&<MaintenanceSwitch ar={ar}/>}
    <section className="card club-summary">
      <div className="club-summary-counts">
        {[{label:t('الأعضاء','Members')+' ('+scopeLabel(ar,{demo:true})+')',value:members.length},{label:t('الفريق','Team'),value:teamCount},{label:t('الفروع','Branches'),value:state.branches.length}].map(item=>
          <div className="club-count" key={item.label}><span>{item.label}</span><strong><StatValue value={item.value===null?'—':num(item.value)}/></strong></div>)}
      </div>
      <div className="club-identity">
        <div>
          <div className="club-identity-line">
            <b>{state.settings.name}</b>
            <span className="badge">{planMode}</span>
            {license&&<span className={'badge '+(license.writable?'active':'neutral')}>{planState}</span>}
          </div>
          <small>{num(state.branches.length)} {t('فرع','branches')} · {state.settings.timezone} · {num(members.length)} {t('عضو','members')}</small>
        </div>
        <span className="club-avatar">
          {state.settings.logo
            ?<Image src={clubLogoSrc(state.settings,tenant)!} alt={state.settings.name} width={44} height={44} unoptimized/>
            :(state.settings.name.trim()[0]??'?').toUpperCase()}
        </span>
      </div>
    </section>

    <div className="club-columns">
      <div className="club-col">
        <section className="card">
          <div className="card-head">
            <div><h2>{t('الباقة والترخيص','Plan & licence')}</h2><p>{license?`${planMode} · ${planState}`:t('لا يظهر ترخيص في هذه الجلسة.','No licence is visible in this session.')}</p></div>
            <span className="badge">{planMode}</span>
          </div>
          {license?<>
            {license.mode==='trial'&&license.ends_at&&<p className="club-plan-line">{t('تجربة تنتهي في','Trial ends on')} <bdi>{displayDate(license.ends_at)}</bdi>{daysLeft!==null&&<> · {daysLeft>0?`${num(daysLeft)} ${t('يومًا متبقيًا','days left')}`:t('انتهت','ended')}</>}</p>}
            {license.mode!=='trial'&&license.ends_at&&<p className="club-plan-line">{t('تنتهي في','Ends on')} <bdi>{displayDate(license.ends_at)}</bdi>{daysLeft!==null&&daysLeft>0&&<> · {num(daysLeft)} {t('يومًا متبقيًا','days left')}</>}</p>}
            <h3 className="club-usage-title">{t('الاستخدام داخل الباقة','Usage inside the plan')}</h3>
            <div className="club-usage">
              {usage.map(row=>{
                const pct=row.limit&&row.limit>0&&row.value!==null?Math.min(100,Math.round(row.value/row.limit*100)):null;
                return <div className="club-usage-row" key={row.key}>
                  <div className="club-usage-head">
                    <span>{row.label}</span>
                    <bdi>{row.value===null?'—':num(row.value)}{row.limit?` / ${num(row.limit)}`:''}</bdi>
                  </div>
                  <div className="club-usage-bar" role="presentation"><i style={{width:(pct??0)+'%'}}/></div>
                </div>;
              })}
            </div>
            <details className="club-details">
              <summary>{t('تفاصيل الباقة','Plan details')}</summary>
              <p>{t('الحدود','Limits')}: {limits?`${num(limits.members)} ${t('عضو','members')} · ${num(limits.branches)} ${t('فرع','branches')} · ${num(limits.staff)} ${t('فرد','staff')}`:'—'}</p>
              <p>{t('تبدأ','Starts')}: <bdi>{license.starts_at?displayDate(license.starts_at):'—'}</bdi></p>
              <p>{t('تنتهي','Ends')}: <bdi>{license.ends_at?displayDate(license.ends_at):'—'}</bdi></p>
              <p>{t('الصيانة حتى','Maintenance until')}: <bdi>{license.maintenance_until?displayDate(license.maintenance_until):'—'}</bdi></p>
            </details>
          </>:<p className="small muted">{t('تظهر الباقة عند توفر الترخيص في الجلسة.','The plan appears when the licence is available in the session.')}</p>}
        </section>

        <section className="card">
          <div className="card-head"><div><h2>{t('كود الدعوة','Invitation code')}</h2><p>{t('لإضافة شخص إلى فريق النادي.','To add someone to the club team.')}</p></div></div>
          {code?<div className="club-code"><bdi dir="ltr">{code}</bdi><CopyButton value={code} label={t('نسخ','Copy')} done={t('تم النسخ','Copied')}/></div>
            :<button type="button" className="button secondary" disabled={!owner||codeBusy} onClick={()=>void createCode()}>{codeBusy?t('جارٍ الإنشاء…','Creating…'):t('إنشاء كود دعوة للاستقبال','Create a reception invite code')}</button>}
          {codeNote&&<p role="alert" className="small">{codeNote}</p>}
          <p className="small muted">{t('الكود صالح 24 ساعة ولمرة واحدة، ويبدأ بصلاحيات عرض فقط. عدّل الدور والفروع من صفحة المستخدمين.','The code is valid for 24 hours and once, and starts read-only. Change the role and branches on the users page.')}</p>
        </section>

        <section className="card">
          <div className="card-head"><div><h2>{t('بيانات النادي','Club details')}</h2><p>{t('ما يقرأه التطبيق والتقارير.','What the app and reports read.')}</p></div></div>
          <div className="preference-row"><span>{t('المنطقة الزمنية','Timezone')}</span><bdi>{state.settings.timezone}</bdi></div>
          <div className="preference-row"><span>{t('العملة','Currency')}</span><bdi>{state.settings.currency}</bdi></div>
          <div className="preference-row"><span>{t('لغة الواجهة','Interface language')}</span><button type="button" className="button secondary" onClick={onLanguage}>{ar?'English':'العربية'}</button></div>
          <div className="preference-row"><span>{t('لغة رسائل الأعضاء','Member messages language')}</span><span className="small muted">{t('حسب العضو','Per member')}</span></div>
          <details className="club-details">
            <summary>{t('تعديل الاسم والشعار','Edit name and logo')}</summary>
            <LogoPicker value={state.settings.logo} ar={ar} busy={busy||!admin} onSave={logo=>mutate({type:'logo.set',logo})}/>
            <form onSubmit={async event=>{
              event.preventDefault();
              const form=new FormData(event.currentTarget);
              await mutate({type:'settings.save',name:form.get('name'),currency:form.get('currency')});
            }}>
              <label>{t('اسم النادي','Club name')}<input name="name" required maxLength={150} defaultValue={state.settings.name}/></label>
              <label>{t('العملة','Currency')}<select name="currency" defaultValue={state.settings.currency}>{['EGP','USD','EUR','GBP','AED','SAR'].map(currency=><option key={currency}>{currency}</option>)}</select></label>
              <button className="button primary" disabled={!admin||busy}>{t('حفظ التغييرات','Save changes')}</button>
            </form>
          </details>
        </section>

        {owner&&<section className="card">
          <div className="card-head"><div><h2>{t('الدفع الأونلاين التلقائي','Online self-renewal payments')}</h2><p>{t('اسمح للأعضاء بالتجديد والدفع أونلاين لحساب ناديك مباشرة عبر Fawry أو InstaPay.','Allow members to renew and pay directly to your club via Fawry or InstaPay.')}</p></div></div>
          <form onSubmit={async event=>{
            event.preventDefault();
            const form=new FormData(event.currentTarget);
            await mutate({type:'payment.gateway.save',enabled:form.get('enabled')==='on',provider:form.get('provider'),merchantId:form.get('merchantId'),instapayAddress:form.get('instapayAddress'),walletNumber:form.get('walletNumber')});
          }}>
            <label className="checkbox"><input type="checkbox" name="enabled" defaultChecked={Boolean(state.settings.paymentGateway?.enabled)}/>{t('تفعيل الدفع الأونلاين في تطبيق العضو','Enable online payment in member app')}</label>
            <label>{t('بوابة الدفع الافتراضية','Default gateway')}<select name="provider" defaultValue={state.settings.paymentGateway?.provider==='fawry'?'fawry':'instapay'}><option value="fawry">Fawry Pay</option><option value="instapay">InstaPay</option></select></label>
            <label>{t('عنوان InstaPay (IPA)','InstaPay address (optional)')}<input name="instapayAddress" dir="ltr" maxLength={120} placeholder="club@instapay" defaultValue={state.settings.paymentGateway?.instapayAddress??''}/></label>
            <label>{t('رقم المحفظة الإلكترونية','E-wallet number')}<input name="walletNumber" dir="ltr" inputMode="tel" maxLength={20} placeholder="01XXXXXXXXX" defaultValue={state.settings.paymentGateway?.walletNumber??''}/></label>
            <label>{t('معرّف التاجر (Merchant ID)','Merchant ID (optional)')}<input name="merchantId" dir="ltr" maxLength={120} defaultValue={state.settings.paymentGateway?.merchantId??''}/></label>
            <button className="button primary" disabled={!admin||busy}>{t('حفظ إعدادات الدفع','Save payment settings')}</button>
          </form>
        </section>}
      </div>

      <div className="club-col">
        <section className="card table-card">
          <div className="card-head">
            <div><h2>{t('الفروع','Branches')}</h2><p>{t('كل فرع بمديره وحضوره المستقل.','Every branch with its own attendance.')}</p></div>
            <button type="button" className="button secondary" disabled={!admin} onClick={()=>onModal({type:'branch'})}>{t('فرع جديد','New branch')}</button>
          </div>
          <div className="table-scroll table-stack" tabIndex={0} role="region" aria-label={t('جدول الفروع','Branches table')}>
            <table>
              <thead><tr>{[t('الفرع','Branch'),t('الأعضاء','Members'),t('حضور اليوم','Today'),t('إجراءات','Actions')].map(head=><th key={head}>{head}</th>)}</tr></thead>
              <tbody>
                {state.branches.map(item=>{
                  const branchMembers=scopedBranchMembers(state,item.id,{demo:true}).length;
                  const branchToday=visitsOmitted?null:state.visits.filter(visit=>visit.branch===item.id&&visit.day===today).length;
                  return <tr key={item.id}>
                    <td data-label={t('الفرع','Branch')}><b>{item.name}</b>{branch===item.id&&<span className="badge active">{t('المفتوح','Open')}</span>}</td>
                    <td data-label={t('الأعضاء','Members')}>{num(branchMembers)}</td>
                    <td data-label={t('حضور اليوم','Today')}>{branchToday===null?UNKNOWN_COUNT:num(branchToday)}</td>
                    <td data-label={t('إجراءات','Actions')}><button type="button" className="text-button" onClick={()=>onBranch(item.id)} disabled={branch===item.id}>{t('عرض','Open')}</button></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          {!state.branches.length&&<p className="small muted">{t('لا توجد فروع بعد. أضف أول فرع للبدء.','No branches yet. Add the first one to start.')}</p>}
          {limits&&<p className="small muted">{t('بإمكانك تسجيل','You can register')} {num(limits.branches)} {t('فرع داخل باقتك.','branches on your plan.')}</p>}
        </section>

        <section className="card table-card">
          <div className="card-head">
            <div><h2>{t('الفريق والصلاحيات','Team & permissions')}</h2><p>{t('مالك، مدير، استقبال ومدرب.','Owner, manager, reception and coach.')}</p></div>
            <button type="button" className="button secondary" disabled={!owner} onClick={onUsers}>{t('إدارة الصلاحيات','Manage access')}</button>
          </div>
          {!owner&&<p className="small muted">{t('قائمة الفريق تظهر لصاحب النادي.','The team list is visible to the club owner.')}</p>}
          {owner&&staffState==='loading'&&<p role="status" className="small">{t('جارٍ تحميل الفريق…','Loading the team…')}</p>}
          {owner&&staffState==='failed'&&<p role="alert" className="small">{t('تعذر تحميل الفريق. أعد المحاولة من صفحة المستخدمين.','Could not load the team. Try again from the users page.')}</p>}
          {owner&&staffState==='ready'&&!staff.length&&<p className="small muted">{t('لا يوجد مستخدمون مرتبطون بعد. أنشئ دعوة للبدء.','No staff have joined yet. Create an invitation to begin.')}</p>}
          {owner&&staffState==='ready'&&staff.length>0&&<div className="table-scroll table-stack" tabIndex={0} role="region" aria-label={t('جدول الفريق','Team table')}>
            <table>
              <thead><tr>{[t('العضو','Member'),t('الصلاحية','Access'),t('الفروع','Branches'),t('الحالة','Status')].map(head=><th key={head}>{head}</th>)}</tr></thead>
              <tbody>
                {staff.slice(0,6).map(person=><tr key={person.user_id}>
                  <td data-label={t('العضو','Member')}><b>{person.name}</b></td>
                  <td data-label={t('الصلاحية','Access')}><span className="badge">{roleLabel(person.role)}</span></td>
                  <td data-label={t('الفروع','Branches')}>{person.role==='owner'?t('كل الفروع','All branches'):(branchNames(person.branches)||'—')}</td>
                  <td data-label={t('الحالة','Status')}>{person.revoked?t('موقوف','Revoked'):t('نشط','Active')}</td>
                </tr>)}
              </tbody>
            </table>
          </div>}
          {owner&&staffState==='ready'&&staff.length>6&&<div className="club-table-foot">
            <span className="small muted">{t('عرض','Showing')} 6 {t('من','of')} {num(staff.length)}</span>
            <button type="button" className="text-button" onClick={onUsers}>{t('عرض كل الفريق','Show the whole team')}</button>
          </div>}
        </section>
      </div>
    </div>
  </div>;
}
