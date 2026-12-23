'use client';
import {WORKSPACE_PATH} from './lib/navigation';
import {usePublicTheme} from './use-public-theme';
import ClubHub from './club-hub';
import SupportNotificationControls from './support-notification-controls';
import {PublicFooter} from './public-chrome';
import PlanEditor from './plan-editor';
import Image from 'next/image';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect,useEffectEvent,useRef,useState,type FormEvent} from 'react';
import {usePreference} from './use-preference';
import {LogOut,Moon,Sun} from 'lucide-react';
import {androidAppVariants,supportApkUrl,supportFallbackQrPath,supportInstallPath,managementApkUrl,managementFallbackQrPath,membersApkUrl,membersFallbackQrPath,resolveSupportApkUrl,resolveManagementApkUrl,resolveMembersApkUrl,generateQrDataUrl,type AndroidVariantId} from './lib/support-release';
import type {Order,CommercialDirectory as Directory} from './lib/commercial-types';
import {displayDate} from './lib/display-date';
import AccountMenu from './account-menu';
import BiometricSwitch from './biometric-switch';
import AccountCard from './account-card';
import ConfirmButton from '../components/ui/confirm-button';

export default function CommercialPanel({platform=false,initialData,paymobAvailable=false,billingPhone='',initialLang}:{platform?:boolean;initialData?:Directory;paymobAvailable?:boolean;billingPhone?:string;initialLang?:'ar'|'en'}){
 const [theme,setTheme]=usePublicTheme();
 const appliedLang=useRef<string|null>(null);const [lang,setLang]=usePreference<'ar'|'en'>('gymos.language',initialLang??'ar'),[data,setData]=useState<Directory|null>(initialData??null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);useEffect(()=>{if(typeof window==='undefined')return;const apply=()=>{const next=new URLSearchParams(window.location.search).get('lang');if((next!=='ar'&&next!=='en')||appliedLang.current===next)return;appliedLang.current=next;setLang(next);};apply();const timers=[0,250,1000].map(ms=>setTimeout(apply,ms));return()=>timers.forEach(clearTimeout);},[setLang]);useEffect(()=>{document.documentElement.lang=lang;document.documentElement.dir=lang==='en'?'ltr':'rtl';},[lang]);
 const [apkHrefs,setApkHrefs]=useState<Record<AndroidVariantId,string>>({support:supportApkUrl,management:managementApkUrl,members:membersApkUrl});
 const [qrSources,setQrSources]=useState<Record<AndroidVariantId,string>>({support:supportFallbackQrPath,management:managementFallbackQrPath,members:membersFallbackQrPath});
 const router=useRouter();
 const [avatar,setAvatar]=useState<{photo:string|null;uploaded:boolean}>({photo:data?.account?.avatarUrl??null,uploaded:Boolean(data?.account?.uploadedAvatar)});
 const [morePages,setMorePages]=useState<{clubs:string|null;orders:string|null;events:string|null}>({clubs:null,orders:null,events:null});
 const [clubSearch,setClubSearch]=useState(''),[orderFilter,setOrderFilter]=useState('pending_review'),[platformTab,setPlatformTab]=useState('clubs'),[grantOpen,setGrantOpen]=useState<string|null>(null);
 const ar=lang==='ar',t=(a:string,e:string)=>ar?a:e;

 useEffect(()=>{
  if(!platform||typeof window==='undefined')return;
  let active=true;
  const nextHrefs:Record<AndroidVariantId,string>={
   support:resolveSupportApkUrl(window.location.origin),
   management:resolveManagementApkUrl(window.location.origin),
   members:resolveMembersApkUrl(window.location.origin)
  };
  void Promise.all(androidAppVariants.map(async v=>[v.id,await generateQrDataUrl(nextHrefs[v.id],v.fallbackQrPath)] as const)).then(entries=>{
   if(active){
    setApkHrefs(nextHrefs);
    setQrSources(Object.fromEntries(entries) as Record<AndroidVariantId,string>);
   }
  });
  return()=>{active=false;};
 },[platform]);

 async function load(){
  const response=await fetch('/api/commercial'+(platform?'?platform=1':''),{cache:'no-store'});
  if(!response.ok)throw Error(response.status===403?'forbidden':'unavailable');
  const next:Directory=await response.json();
  setData(next);
  setMorePages({clubs:next.clubsNext??null,orders:next.ordersNext??null,events:next.eventsNext??null});
 }
 async function loadMorePlatform(kind:'clubs'|'orders'|'events'){
  const cursor=morePages[kind];
  if(!cursor)return;
  const response=await fetch('/api/commercial?platform=1&'+kind+'Before='+encodeURIComponent(cursor),{cache:'no-store'});
  if(!response.ok)return;
  const page:Directory=await response.json();
  setData(previous=>previous?{...previous,
    clubs:kind==='clubs'?[...previous.clubs,...page.clubs]:previous.clubs,
    orders:kind==='orders'?[...previous.orders,...page.orders]:previous.orders,
    events:kind==='events'?[...previous.events,...page.events]:previous.events,
  }:previous);
  setMorePages(previous=>({...previous,[kind]:(kind==='clubs'?page.clubsNext:kind==='orders'?page.ordersNext:page.eventsNext)??null}));
 }

 useEffect(()=>{
  if(initialData)return;
  let active=true;
  fetch('/api/commercial'+(platform?'?platform=1':''),{cache:'no-store'}).then(async response=>{
   if(!response.ok)throw Error();
   const value=await response.json();
   if(active)setData(value);
  }).catch(()=>{
   if(active){
    setFailed(true);
    setMessage(lang==='ar'?'تعذر فتح الصفحة. تحقق من صلاحية الحساب وتفعيل الخدمة.':'Unable to open this page. Check account access and service availability.');
   }
  });
  return()=>{active=false;};
 },[platform,lang,initialData]);

 const syncLoad=useEffectEvent(()=>{if(!busy&&document.visibilityState==='visible')void load().catch(()=>undefined);});
 useEffect(()=>{
  if(typeof window==='undefined')return;
  let active=true;
  const sync=()=>{if(active)syncLoad();};
  const timer=setInterval(sync,30000);
  window.addEventListener('focus',sync);window.addEventListener('online',sync);document.addEventListener('visibilitychange',sync);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',sync);window.removeEventListener('online',sync);document.removeEventListener('visibilitychange',sync);};
 },[platform]);

 async function send(body:Record<string,unknown>,endpoint='/api/commercial'){
  if(busy)return;
  setBusy(true);
  setMessage('');
  setFailed(false);
  try{
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const result=await response.json();
   if(!response.ok){
    const errors:Record<string,string>={
     trialUsed:t('تم استخدام التجربة المجانية لهذا الحساب أو النادي.','This account or club already used its free trial.'),
     trialUnavailable:t('التجربة متاحة لنادٍ جديد غير مفعل فقط.','Trials are only available to new, unactivated clubs.'),
     openRequest:t('يوجد طلب مفتوح لهذا النادي بالفعل.','This club already has an open request.'),
     conflict:t('البيانات تغيرت. حدّث الصفحة ثم حاول مجددًا.','Data changed. Refresh and try again.'),
     paymentMismatch:t('المبلغ المحوّل لا يطابق المبلغ المطلوب. راجع التحويل أولًا.','Transferred amount does not match the requested amount. Review the transfer.'),
     forbidden:t('ليست لديك الصلاحية.','You do not have permission.')
    };
    throw Error(errors[result.error]??t('تعذر الحفظ. راجع الحقول ثم حاول مجددًا.','Could not save. Check the fields and retry.'));
   }
   if(body.action==='support.stop'){router.push('/platform');router.refresh();return;}
   if(body.action==='select'||body.action==='setup'||body.action==='trial.start'&&body.open===true||body.action==='claim'||body.action==='support.start'){
    router.push(WORKSPACE_PATH);
    router.refresh();
    return;
   }
   setMessage(t('تم الحفظ.','Saved.'));
   await load();
  }catch(error){
   setFailed(true);
   setMessage(error instanceof Error?error.message:t('تعذر الاتصال.','Connection failed.'));
  }finally{
   setBusy(false);
  }
 }

 function submit(event:FormEvent<HTMLFormElement>,body:Record<string,unknown>,convert?:(values:Record<string,FormDataEntryValue>)=>Record<string,unknown>){
  event.preventDefault();
  const values=Object.fromEntries(new FormData(event.currentTarget));
  void send({...body,...(convert?convert(values):values)});
 }

 const minorFromInput=(value:unknown)=>{const n=Number(String(value??''));return value===''||value===undefined||!Number.isFinite(n)?null:Math.round(n*100);};
 const money=(value:string|null,currency:string)=>value===null?t('بانتظار عرض السعر','Awaiting quotation'):new Intl.NumberFormat(ar?'ar-EG-u-nu-latn':'en-GB',{style:'currency',currency}).format(Number(value)/100);
 const statuses:Record<string,string>={quote_requested:t('طلب عرض سعر','Quote requested'),awaiting_payment:t('بانتظار التحويل','Awaiting transfer'),pending_review:t('التحويل قيد المراجعة','Transfer under review'),approved:t('معتمد','Approved'),rejected:t('مرفوض','Rejected'),cancelled:t('ملغى','Cancelled'),active:t('نشط','Active'),pending:t('بانتظار التفعيل','Pending activation'),suspended:t('موقوف','Suspended')};
 const field=(name:string,label:string,value='',type='text',required=true)=><label>{label}<input name={name} defaultValue={value} type={type} required={required} maxLength={type==='text'?200:undefined} min={type==='number'?'0':undefined} step={type==='number'?'0.01':undefined}/></label>;

 function orderCard(order:Order,tenant?:string){
  return <article className="commercial-order" key={order.id}>
   <div><strong>{order.club_name??order.mode}</strong><span className="commercial-tag">{statuses[order.status]??order.status}</span></div>
   <p>{money(order.expected_minor,order.currency)} · {order.mode}</p>
   <small>{order.id}</small>
   {order.transfer_ref&&<p>{t('مرجع التحويل','Transfer reference')}: {order.transfer_ref} · {order.transfer_day?.slice(0,10)} · {money(order.paid_minor,order.currency)}</p>}
   {order.review_note&&<p>{order.review_note}</p>}
   {tenant&&order.status==='awaiting_payment'&&<><div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}}><ConfirmButton question={t('تدفع '+money(order.expected_minor,order.currency)+' عبر InstaPay؟','Pay '+money(order.expected_minor,order.currency)+' with InstaPay?')} detail={t('هتفتح صفحة الدفع بالمبلغ ده. مفيش أي خصم بيحصل قبل ما تأكد التحويل هناك.','The payment page opens for that amount. Nothing is charged until you confirm the transfer there.')} irreversible confirmLabel={t('افتح صفحة الدفع','Open the payment page')}  type="button" className="button primary" disabled={busy} onConfirm={async()=>{setBusy(true);setMessage('');try{const r=await fetch('/api/platform-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tenantId:tenant,orderId:order.id,provider:'instapay'}),signal:AbortSignal.timeout(15000)});const d=await r.json() as {ok?:boolean;checkoutUrl?:string|null;instapayAddress?:string|null;reference?:string};if(!r.ok||!d.ok){setMessage(t('تعذر فتح رابط InstaPay حالياً.','Unable to open InstaPay link right now.'));return;}if(d.checkoutUrl){window.open(d.checkoutUrl,'_blank','noopener,noreferrer');setMessage(t(`حساب InstaPay: ${d.instapayAddress} · المرجع: ${d.reference}. بعد التحويل أدخل المرجع بالأسفل للمراجعة.`,`InstaPay: ${d.instapayAddress} · Ref: ${d.reference}. Submit the transfer reference below after paying.`));}else setMessage(t(`مرجع التحويل ${d.reference} جاهز (أضف PLATFORM_INSTAPAY_ADDRESS على الخادم لإظهار رابط الدفع المباشر).`,`Reference ${d.reference} ready (set PLATFORM_INSTAPAY_ADDRESS on server for direct link).`));}catch{setMessage(t('تعذر الاتصال ببوابة الدفع.','Could not reach payment gateway.'));}finally{setBusy(false);}}}>{t('الدفع عبر InstaPay','Pay via InstaPay')}</ConfirmButton></div><form onSubmit={event=>submit(event,{action:'transfer',tenant,id:order.id},v=>({...v,amount:Math.round(Number(v.amount)*100)}))}>{field('reference',t('مرجع التحويل','Transfer reference'))}{field('day',t('تاريخ التحويل','Transfer date'),'','date')}{field('amount',t('المبلغ المحوّل','Transferred amount'),'','number')}<button disabled={busy}>{t('إرسال للمراجعة','Submit for review')}</button></form></>}
   {tenant&&['quote_requested','awaiting_payment','pending_review'].includes(order.status)&&<ConfirmButton question={t('إلغاء طلب الاشتراك؟','Cancel this subscription request?')} detail={t('الطلب هيتلغي ومش هيرجع؛ تقدر تعمل طلب جديد بعدها.','The request is cancelled for good; you can start a new one later.')} irreversible confirmLabel={t('إلغاء الطلب','Cancel request')} className="quiet" disabled={busy} onConfirm={()=>void send({action:'cancel',tenant,id:order.id})}>{t('إلغاء الطلب','Cancel request')}</ConfirmButton>}
   {platform&&order.status==='quote_requested'&&<form onSubmit={event=>submit(event,{action:'quote',id:order.id},v=>({...v,amount:Math.round(Number(v.amount)*100)}))}>{field('amount',t('قيمة العرض','Quoted amount'),'','number')}{field('note',t('شروط التفعيل والصيانة والدعم المتفق عليها','Agreed activation, maintenance and support terms'))}<button disabled={busy}>{t('إرسال عرض السعر','Send quote')}</button></form>}
   {platform&&order.status==='pending_review'&&<form onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget),action=(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');void send({action,id:order.id,note:form.get('note'),confirm:form.get('verified')==='on'?'VERIFIED_TRANSFER':''});}}>{field('note',t('ملاحظات المراجعة','Review notes'))}<label className="commercial-check"><input name="verified" type="checkbox"/>{t('تحققت بنفسي من وصول التحويل بالقيمة المطلوبة','I verified receipt of the requested amount')}</label><button disabled={busy} value="approve">{t('اعتماد وتفعيل','Approve & activate')}</button><button className="quiet" disabled={busy} value="reject">{t('رفض','Reject')}</button></form>}
  </article>;
 }

 if(!platform&&data)return <ClubHub paymobAvailable={paymobAvailable} billingPhone={billingPhone} data={data} ar={ar} busy={busy} message={message} failed={failed} onAction={send} onLanguage={()=>setLang(ar?'en':'ar')} theme={theme} onTheme={()=>setTheme(theme==='dark'?'light':'dark')}/>;

 return <main className="commercial-shell" data-color-mode={theme} dir={ar?'rtl':'ltr'}>
  <header>
   <Link href={platform?"/platform":"/clubs"} onClick={()=>{if(platform){setPlatformTab('clubs');setClubSearch('');}}} style={{display:'inline-flex',alignItems:'center',gap:10}}>
    <Image src={platform?"/icons/support-192.png?v=20261030-role-icons":"/icons/icon-192.png?v=20261029-gymeg"} width={36} height={36} alt="GymEG" unoptimized style={{borderRadius:8}}/>
    <span>GymEG</span>
   </Link>
   <nav>
    <Link href="/">{t('الموقع الرئيسي','Main website')}</Link>
    {platform&&<Link href={supportInstallPath} onClick={(e)=>{if(platform){e.preventDefault();setPlatformTab('apps');}}}>{t('تطبيقات الموبايل','Mobile apps')}</Link>}
    <Link href="/clubs">{t('أنديتي','My clubs')}</Link>
    {data?.platform&&<Link href="/platform">{t('إدارة المنصة','Platform admin')}</Link>}
    {data&&<AccountMenu initial={(data.account?.name||data.account?.email||'?').trim().charAt(0).toUpperCase()} photo={avatar.photo} ar={ar} biometric={<BiometricSwitch ar={ar}/>} onSettings={()=>setPlatformTab('settings')} onSignOut={()=>{router.push('/sign-out');}}/>}
    <button type="button" className="quiet" onClick={()=>setTheme(theme==='dark'?'light':'dark')} aria-label={theme==='dark'?t('الوضع النهاري','Light mode'):t('الوضع الليلي','Dark mode')} aria-pressed={theme==='light'} title={theme==='dark'?t('الوضع النهاري','Light mode'):t('الوضع الليلي','Dark mode')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
    <button className="quiet" onClick={()=>setLang(ar?'en':'ar')}>{ar?'English':'العربية'}</button>
   </nav>
  </header>
  {platform&&<nav aria-label="Support" className="commercial-support-link"><Link href="/support-requests?platform=1">{t('طلبات الدعم','Support requests')}</Link></nav>}

  {platform&&<div className="commercial-support-banner">
   <div className="commercial-support-status">
    <span className="commercial-support-indicator" aria-hidden="true"/>
    <div>
     <strong>{t('وضع إدارة المنصة والدعم الفني','Platform Owner & Support Mode')}</strong>
     <span>{t('لفتح نادٍ للدعم اضغط «فتح النادي للدعم» أسفل النادي: جلسة مؤقتة للقراءة فقط (15 دقيقة) تُسجَّل في سجل الإدارة','To support a club, use "Open club for support" under it: a temporary read-only session (15 minutes) recorded in the audit trail')}</span>
    </div>
   </div>
   {data?.support&&<ConfirmButton question={t('تنهي جلسة الدعم على نادي '+data!.support!.clubName+'؟','End the support session on '+data!.support!.clubName+'?')} detail={t('جلسة القراءة فقط على نادي '+data!.support!.clubName+' هتتقفل حالًا، وترجع لإدارة المنصة.','The read-only session on '+data!.support!.clubName+' closes now and you return to platform administration.')} confirmLabel={t('أنهِ الجلسة','End session')} className="button secondary text-button" disabled={busy} onConfirm={()=>void send({action:"support.stop"})}>{t("إنهاء جلسة الدعم على "+data!.support!.clubName,"End the support session on "+data!.support!.clubName)}</ConfirmButton>}
  </div>}

  {platform&&<SupportNotificationControls ar={ar}/>}

  <section className="commercial-hero">
   <span>GymEG BUSINESS</span>
   <h1>{platform?t('لوحة مالك المنصة','Platform owner dashboard'):t('أنديتك، في مكان واحد.','Your clubs, in one place.')}</h1>
   <p>{platform?t('أندية مستقلة. تراخيص واضحة. كل تفعيل له سجل.','Independent clubs. Clear licenses. An audit trail for every activation.'):t('اختار النادي، تابع الترخيص، وقدّم طلب التفعيل أو التجديد.','Choose a club, follow its license, and request activation or renewal.')}</p>
  </section>

  {platform&&<nav className="hub-tabs" aria-label={t('أقسام إدارة المنصة','Platform sections')}>
   {[
    ['clubs',t('الأندية والاشتراكات','Clubs & licenses')],
    ['apps',t('تطبيقات الموبايل','Mobile apps')],
    ['requests',t('طلبات التفعيل','Activation requests')],
    ['settings',t('الإعدادات التجارية','Business settings')],
    ['activity',t('سجل الإدارة','Audit trail')]
   ].map(([id,label])=><button key={id} aria-current={platformTab===id?'page':undefined} className={platformTab===id?'selected':''} onClick={()=>setPlatformTab(id)}>{label}</button>)}
  </nav>}

  {message&&<p className={'commercial-message '+(failed?'error':'')} role="status">{message}</p>}
  {!data&&!failed&&<p role="status">{t('جارٍ التحميل…','Loading…')}</p>}

  {data&&<>
   <section className="commercial-card" hidden={platform&&platformTab!=='clubs'}>
    <h2>{platform?t('ابدأ من هنا','Start here'):t('افتح ناديك للعمل','Open your club')}</h2>
    <p>{platform?t('راجع طلبات التفعيل أولًا، ثم ابحث عن النادي. إعدادات الأسعار والتحويل موجودة في قسم الإعدادات.','Review activation requests first, then find a club. Pricing and transfer settings are in the settings tab.'):t('افتح النادي لإدارة الأعضاء والحضور. إنشاء نادي جديد والانضمام بدعوة خيارات منفصلة أدناه.','Open a club to manage members and attendance. Creating a club and joining by invitation are separate options below.')}</p>
    {platform&&<div className="commercial-metrics">
     <button type="button" onClick={()=>setPlatformTab('clubs')}><b>{data.clubs.length}</b><span>{t('الأندية المسجلة','Registered clubs')}</span></button>
     <button type="button" onClick={()=>{setPlatformTab('requests');setOrderFilter('pending_review');}}><b>{data.orders.filter(o=>o.status==='pending_review').length}</b><span>{t('تحويلات تحتاج مراجعتك','Transfers to review')}</span></button>
     <button type="button" onClick={()=>{setPlatformTab('requests');setOrderFilter('quote_requested');}}><b>{data.orders.filter(o=>o.status==='quote_requested').length}</b><span>{t('طلبات عرض سعر','Quote requests')}</span></button>
    </div>}
    {platform&&data.stats&&(()=>{const st=data.stats,pct=Math.min(100,Math.round(st.dbBytes/st.dbLimitBytes*100)),mb=(st.dbBytes/1048576).toFixed(0),tone=pct>=80?'#e5484d':pct>=60?'#f5a524':'#7c3aed';return <div className="commercial-health" aria-label={t('حالة المنصة','Platform health')} style={{marginTop:14,display:'grid',gap:10}}>
     <div><div style={{display:'flex',justifyContent:'space-between',gap:8}}><span>{t('حجم قاعدة البيانات','Database size')}</span><b dir="ltr">{mb} / 500 MB · {pct}%</b></div><div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} style={{height:8,borderRadius:99,background:'rgba(255,255,255,.12)',overflow:'hidden',marginTop:6}}><div style={{width:'100%',height:'100%',background:tone,transform:'scaleX('+(pct/100)+')',transformOrigin:ar?'right':'left',transition:'transform .25s ease'}}/></div>{pct>=60&&<small>{t('اقتربت من حد الخطة المجانية (500 ميجا). راجع حجم الصور والنسخ الاحتياطية قبل أن تمتلئ.','Close to the free plan limit (500 MB). Review photo and backup size before it fills.')}</small>}</div>
     <div className="commercial-metrics"><span><b>{st.owners}</b> {t('حسابات أنشأت ناديًا','accounts with a club')}</span><span><b>{st.newClubs7d}</b> {t('أندية جديدة آخر 7 أيام','new clubs in 7 days')}</span><span><b>{st.trials}</b> {t('تجارب بدأت','trials started')}{st.trialsTotal>0&&<small style={{display:'block',opacity:.65,fontSize:11,fontWeight:400}}>{t('من إجمالي '+st.trialsTotal+' منذ البداية','of '+st.trialsTotal+' since launch')}</small>}</span><span><b>{st.paid}</b> {t('تراخيص مدفوعة نشطة','active paid licences')}</span><span><b>{st.openOrders}</b> {t('طلبات مفتوحة','open orders')}</span></div>
    </div>})()}
    <div className="commercial-directory-bar" id="club-directory">
     <label className="commercial-search-label">
      <span>{t('البحث عن نادي بالاسم أو المعرّف','Find a club by name or ID')}</span>
      <input type="search" value={clubSearch} onChange={e=>setClubSearch(e.target.value)} placeholder={t('ابحث عن نادٍ','Search a club')} title={t('اكتب اسم النادي أو الكود للبحث','Type a club name or ID to filter')}/>
     </label>
     <span className="commercial-count-badge" role="status">{data.clubs.filter(club=>[club.name,club.id].some(value=>value.toLocaleLowerCase().includes(clubSearch.trim().toLocaleLowerCase()))).length} {t('نادي مطابق','matching clubs')}</span>
     <small className="commercial-note">{t('البحث بيدور في الأندية المحمّلة بس، مش في كل الأندية.','Search only looks at the clubs already loaded, not all of them.')}</small>
    </div>
    {morePages.clubs&&<button type="button" className="button secondary" onClick={()=>void loadMorePlatform('clubs')}>{t('تحميل أندية أقدم','Load older clubs')}</button>}
   </section>

   {!platform&&<section className="commercial-card">
    <h2>{t('ابدأ بالترتيب الصحيح','Start in the right order')}</h2>
    <ol>
     <li><b>{t('حساب المالك','Owner account')}</b> — {data.account?.name} <bdi>{data.account?.email}</bdi><p>{t('أنت مسجل بالفعل. أي نادي تنشئه الآن سيكون مملوكًا لهذا الحساب؛ لا تحتاج إنشاء كلمة مرور ثانية للنادي.','You are already signed in. Clubs created now belong to this account; a club does not need a second password.')}</p></li>
     <li>{t('أنشئ ناديك المستقل من النموذج أدناه.','Create your independent club below.')}</li>
     <li>{t('ابدأ تجربة 14 يومًا للنادي الجديد المؤهل، ثم افتح النادي.','Start the eligible new club’s 14-day trial, then open the club.')}</li>
    </ol>
    <p>{t('بتجهز النظام لمالك مختلف؟ لازم هو ينشئ حسابه ببريده وكلمة مروره أولًا. كود دعوة الموظف لا ينشئ حساب مالك.','Setting up for a different owner? That owner must first register with their own email and password. A staff invitation does not create an owner account.')}</p>
   </section>}

   {!platform&&<section className="commercial-card">
    <details>
     <summary>{t('للموظفين فقط: الانضمام بدعوة فريق (اختياري)','Staff only: join with a team invitation (optional)')}</summary>
     <form onSubmit={event=>{event.preventDefault();void send({action:'claim',code:new FormData(event.currentTarget).get('code')},'/api/team');}}>
      {field('code',t('كود الدعوة','Invitation code'))}
      <button disabled={busy}>{t('قبول الدعوة','Accept invitation')}</button>
     </form>
    </details>
   </section>}

   <div className="commercial-grid" hidden={platform&&platformTab!=='clubs'}>
    {!platform&&<section className="commercial-card">
     <h2>{t('إنشاء نادي مستقل','Create an independent club')}</h2>
     <p>{t('أنشئ ناديك بدون دعوة، ثم ابدأ التجربة المجانية لمدة 14 يومًا مرة واحدة. بياناته منفصلة عن باقي الأندية.','Create your club without an invitation, then start your one-time 14-day free trial. Its data is isolated from other clubs.')}</p>
     <form onSubmit={event=>submit(event,{action:'create'})}>
      {field('name',t('اسم النادي','Club name'))}
      <button disabled={busy}>{t('إنشاء النادي','Create club')}</button>
     </form>
    </section>}
    {data.clubs.filter(club=>[club.name,club.id].some(value=>value.toLocaleLowerCase().includes(clubSearch.trim().toLocaleLowerCase()))).map(club=><section className="commercial-card commercial-club-card" key={club.id}>
     <div className="commercial-club-header">
      <small className="commercial-club-account">{t('الحساب','Account')}</small>
      <h2>{club.name}</h2>
      <small className="commercial-club-id">{club.id}</small>
     </div>
     <div className="commercial-club-status">
      <span className="commercial-tag">{statuses[club.license?.status??club.status??'']??''}</span>
      <span className="commercial-mode-pill">{({trial:t('تجربة','Trial'),monthly:t('شهري','Monthly'),annual:t('سنوي','Annual'),perpetual:t('دائم','Perpetual'),maintenance:t('صيانة','Maintenance')})[club.license?.mode??club.mode??'']??(club.license?.mode??club.mode)}</span>
     </div>
     {club.license?.mode==='trial'&&<p className="commercial-note">{t('تجربة مجانية 14 يومًا — لا تتجدد تلقائيًا','Free 14-day trial — no automatic renewal')}</p>}
     {club.license?.ends_at&&<p className="commercial-note" suppressHydrationWarning>{t('نهاية الترخيص','License ends')}: {displayDate(club.license.ends_at)}</p>}
     {platform&&data.ownerComplimentary&&<ConfirmButton question={t(`فتح نادي ${club.name} بصلاحية إدارة؟`,`Open ${club.name} with management access?`)} detail={t('هتدخل مساحة النادي كصاحب/مدير، وكل حاجة بتتسجل في سجل النشاط.','You enter the club workspace as its owner or manager, and the visit is written to the activity log.')} confirmLabel={t('افتح النادي','Open club')} className="button primary commercial-btn-block" disabled={busy} onConfirm={()=>void send({action:'select',tenant:club.id})}>{t('فتح وإدارة النادي','Open & manage club')}</ConfirmButton>}
     {platform&&<form className="commercial-support-form" onSubmit={event=>submit(event,{action:'support.start',tenant:club.id})}>{field('reason',t('سبب جلسة الدعم (8 أحرف على الأقل)','Support reason (at least 8 characters)'))}<button className="button secondary commercial-btn-block" disabled={busy}>{t('فتح النادي للدعم — قراءة فقط','Open club for support — read only')}</button></form>}
     {platform&&<div className="commercial-grant"><button type="button" className="button primary commercial-btn-block" disabled={busy} onClick={()=>setGrantOpen(grantOpen===club.id?null:club.id)}>{t('تفعيل يدوي للترخيص','Manual licence activation')}</button>{grantOpen===club.id&&<form className="commercial-support-form" onSubmit={event=>{submit(event,{action:'license.grant',tenant:club.id});setGrantOpen(null);}}><p>{t('يفعّل الترخيص بتاريخ بداية ونهاية محددين بدون طلب أو تحويل، ويُسجَّل السبب في سجل النشاط.','Activates the licence with explicit start and end dates, with no order or transfer, and records the reason in the audit log.')}</p><label>{t('نظام الترخيص','Licence model')}<select name="mode" defaultValue={club.license?.mode??'monthly'}><option value="monthly">{t('شهري','Monthly')}</option><option value="annual">{t('سنوي','Annual')}</option><option value="trial">{t('تجربة','Trial')}</option><option value="perpetual">{t('دائم','Perpetual')}</option></select></label>{field('starts',t('تاريخ البداية','Start date'),'','date')}{field('ends',t('تاريخ النهاية','End date (ignored for perpetual)'),'','date')}{field('note',t('سبب التفعيل (يُسجَّل في سجل النشاط)','Reason (recorded in the audit log)'))}<button className="button secondary commercial-btn-block commercial-grant-btn" disabled={busy} title={t(`تفعيل الترخيص — ${club.name}`,`Activate licence — ${club.name}`)}><span className="commercial-grant-title">{t('تفعيل الترخيص','Activate licence')}</span><span className="commercial-grant-club" dir="auto">{club.name}</span></button></form>}</div>}
     {!platform&&club.role==='owner'&&!data.trialUsed&&club.license?.status==='pending'&&<ConfirmButton question={t('ابدأ تجربة 14 يومًا لهذا النادي؟','Start the 14-day trial for this club?')} detail={t('التجربة مرة واحدة للحساب وتبدأ من دلوقتي.','The trial is once per account and starts now.')} irreversible confirmLabel={t('ابدأ التجربة','Start trial')} disabled={busy} onConfirm={()=>void send({action:'trial.start',tenant:club.id})}>{t('ابدأ تجربتك المجانية — 14 يومًا','Start your free 14-day trial')}</ConfirmButton>}
     {!platform&&<ConfirmButton question={t('تفتح نادي '+club.name+'؟','Open the club '+club.name+'?')} detail={t('الشاشة بتتحول للنادي ده، وكل اللي هتعمله بعد كده بيتم عليه.','The screen switches to this club and everything you do next applies to it.')} confirmLabel={t('فتح النادي','Open club')}  disabled={busy} onConfirm={()=>void send({action:'select',tenant:club.id})}>{t('فتح النادي','Open club')}</ConfirmButton>}
     {!platform&&club.role==='owner'&&<><form onSubmit={event=>submit(event,{action:'order',tenant:club.id})}><p>{t('التطبيق مدفوع بباقات الأساسية والقياسية والاحترافية المعلنة في صفحة الباقات (شهري أو سنوي). اطلب عرض السعر لناديك وحوّل المبلغ وسجّل المرجع.','Paid software with the Basic, Standard and Pro plans published on the Pricing page (monthly or yearly). Request a quotation for your club, transfer the amount and enter the reference.')}</p><label>{t('نظام الترخيص','License model')}<select name="mode"><option value="monthly">{t('شهري','Monthly')}</option><option value="annual">{t('سنوي','Annual')}</option><option value="perpetual">{t('دائم + صيانة سنوية','Perpetual + annual maintenance')}</option>{club.license?.mode==='perpetual'&&<option value="maintenance">{t('تجديد الصيانة السنوية','Renew annual maintenance')}</option>}</select></label><button disabled={busy}>{t('طلب عرض سعر وتفعيل','Request quotation & activation')}</button></form>{club.requests?.map(order=>orderCard(order,club.id))}<details><summary>{t('ملكية النادي','Club ownership')}</summary><p>{t('ادعُ المستخدم أولًا من قسم الفريق. المالك الإضافي يحصل على إدارة النادي بالكامل. لا يمكن إزالة آخر مالك.','Invite the user from Team first. An additional owner gets full club control. The last owner cannot be removed.')}</p><form onSubmit={event=>submit(event,{tenant:club.id},v=>({...v,confirm:v.confirm==='on'?'CHANGE_OWNERSHIP':''}))}><label>{t('المستخدم','User')}<select name="user">{club.members?.map(member=><option key={member.user_id} value={member.user_id}>{member.name} · {member.role}</option>)}</select></label><label>{t('الإجراء','Action')}<select name="action"><option value="owner.add">{t('تعيين مالك إضافي','Add owner')}</option><option value="owner.remove">{t('إلغاء وصول مالك','Remove owner access')}</option></select></label><label className="commercial-check"><input name="confirm" type="checkbox" required/>{t('أؤكد تغيير صلاحيات الملكية','I confirm the ownership change')}</label><button disabled={busy}>{t('تنفيذ تغيير الملكية','Apply ownership change')}</button></form></details></>}
     {platform&&<form className="commercial-suspend-form" onSubmit={event=>submit(event,{action:club.status==='suspended'?'resume':'suspend',tenant:club.id,revision:club.revision})}>{field('note',t('سبب تغيير حالة الترخيص','Reason for license status change'))}<button className="quiet" disabled={busy}>{club.status==='suspended'?t('رفع الإيقاف','Resume'):t('إيقاف التعديلات','Suspend writes')}</button></form>}
     {platform&&<details className="commercial-club-edit"><summary>{t('تعديل بيانات وحدود النادي','Edit club details & limits')}</summary><form onSubmit={event=>submit(event,{action:'club.update',tenant:club.id,revision:club.license?.revision??club.revision},v=>({...v,limits:{branches:Number(v.branches),members:Number(v.members),staff:Number(v.staff)}}))}>{field('name',t('اسم النادي','Club name'),club.name)}<label>{t('نظام الترخيص','License mode')}<select name="mode" defaultValue={club.license?.mode??club.mode??'trial'}><option value="trial">{t('تجربة','Trial')}</option><option value="monthly">{t('شهري','Monthly')}</option><option value="annual">{t('سنوي','Annual')}</option><option value="perpetual">{t('دائم','Perpetual')}</option></select></label><label>{t('حالة الترخيص','License status')}<select name="status" defaultValue={club.license?.status??club.status??'active'}><option value="active">{t('مفعل','Active')}</option><option value="pending">{t('معلق','Pending')}</option><option value="suspended">{t('موقوف','Suspended')}</option></select></label>{field('ends_at',t('تاريخ انتهاء الترخيص (اختياري)','License end date (optional)'),club.license?.ends_at?String(club.license.ends_at).slice(0,10):'','date',false)}{field('branches',t('حد الفروع','Branch limit'),String(club.license?.limits?.branches??club.limits?.branches??5),'number')}{field('members',t('حد الأعضاء','Member limit'),String(club.license?.limits?.members??club.limits?.members??1000),'number')}{field('staff',t('حد المستخدمين','Staff limit'),String(club.license?.limits?.staff??club.limits?.staff??20),'number')}<button className="button secondary commercial-btn-block" disabled={busy}>{t('حفظ تعديلات النادي','Save club changes')}</button></form></details>}
     {platform&&<details className="commercial-club-danger"><summary>{t('حذف النادي نهائيًا','Delete club permanently')}</summary><form onSubmit={event=>submit(event,{action:'club.delete',tenant:club.id},v=>({...v,confirm:v.confirm==='on'?'DELETE_CLUB':''}))}>{field('note',t('سبب الحذف (اختياري)','Deletion reason (optional)'),'','text',false)}<label className="commercial-check"><input name="confirm" type="checkbox" required/>{t('أؤكد حذف النادي وجميع بياناته نهائيًا','I confirm permanently deleting this club and all its data')}</label><button className="quiet" disabled={busy}>{t('تأكيد حذف النادي','Confirm delete club')}</button></form></details>}
    </section>)}
   </div>

   {platform&&<section className="commercial-card commercial-apps-section" hidden={platformTab!=='clubs'&&platformTab!=='apps'}>
    <div className="commercial-apps-header">
     <span className="commercial-apps-pill">{t('منظومة تطبيقات الهاتف المحمول','Official Mobile Applications')}</span>
     <h2>{t('تطبيقات GymEG الرسمية للهواتف الذكية','Official GymEG Mobile Applications')}</h2>
     <p>{t('ثلاثة تطبيقات مخصصة بصيغة APK جاهزة للتحميل المباشر مع أكواد QR للمسح السريع بكاميرا الهاتف ودليل التثبيت لنسخ iPhone.','Three dedicated APK packages ready for direct download with camera-scannable QR codes and iPhone installation guides.')}</p>

    </div>
    <div className="commercial-apps-grid">
     {androidAppVariants.map(v=><div className="commercial-app-card" key={v.id} data-variant={v.id}>
      <div className="commercial-app-top">
       <Image src={v.iconPath} width={58} height={58} alt={t(v.arTitle,v.enTitle)} unoptimized style={{borderRadius:16,boxShadow:'0 4px 14px rgba(0,0,0,0.18)'}}/>
       <div className="commercial-app-meta">
        <h3>{t(v.arTitle,v.enTitle)}</h3>
        <div className="commercial-app-badges">
         <span className="commercial-app-badge">v{v.version}</span>
         <span className="commercial-app-os-badge">Android {v.minAndroid}+</span>
        </div>
       </div>
      </div>
      <div className="commercial-app-qr-box">
       <a href={apkHrefs[v.id]} download={v.filename} title={t(v.arCta,v.enCta)}>
        <Image src={qrSources[v.id]} width={96} height={96} alt={t(v.arQrAlt,v.enQrAlt)} unoptimized className="commercial-app-qr-img"/>
       </a>
       <div className="commercial-app-qr-info">
        <strong>{t('مسح بالكاميرا','Scan with Camera')}</strong>
        <small>{t('وجّه كاميرا الهاتف نحو الكود للتثبيت المباشر','Scan with phone camera to download directly')}</small>
       </div>
      </div>
      <div className="commercial-app-actions">
       <a className="button primary commercial-app-download" href={apkHrefs[v.id]} download={v.filename}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{marginInlineEnd:6}}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        <span>{t(v.arCta,v.enCta)}</span>
       </a>
       <Link className="button secondary commercial-app-guide" href={v.installPath}>
        {t('تعليمات التثبيت ونسخة iPhone','Setup guide & iPhone version')}
       </Link>
      </div>
     </div>)}
    </div>
   </section>}
   {platform&&<section className="commercial-card" hidden={platformTab!=='clubs'&&platformTab!=='apps'} id="platform-guides"><h2>{t('الأدلة','Guides')}</h2><div style={{display:'flex',gap:10,flexWrap:'wrap'}}><Link className="button secondary" href="/guides/platform-owner">{t('دليل مالك المنصة','Platform owner guide')}</Link><Link className="button secondary" href="/guides/support">{t('دليل تطبيق الدعم','Support app guide')}</Link></div></section>}

   {platform&&<section className="commercial-card" hidden={platformTab!=='settings'}><h2>{t('الخطط المنشورة','Published plans')}</h2><p className="form-note">{t('صاحب المنصة فقط يعدّل أسعار الخطط وحدودها وما تشمله.','Only the platform owner edits plan prices, limits and what each plan includes.')}</p><PlanEditor plans={data.plans as never} busy={busy} submit={submit} t={t}/></section>}
   {platform?<><section className="commercial-card" hidden={platformTab!=='settings'}><h2>{t('حدود الاتفاق الداخلية','Internal agreement limits')}</h2><form key={'custom'} onSubmit={event=>submit(event,{action:'plan',revision:data.plans.find(p=>p.id==='custom')?.revision??0},v=>({...v,published:true,limits:{branches:Number(v.branches),members:Number(v.members),staff:Number(v.staff)},features:{pulse:v.feature_pulse==='on',whatsappAutomation:v.feature_whatsappAutomation==='on',gates:v.feature_gates==='on',sms:v.feature_sms==='on'},...Object.fromEntries(['monthly','annual','perpetual','maintenance'].map(key=>[key,null]))}))}>{field('id',t('معرّف الاتفاق الداخلي','Internal agreement ID'),'custom')}{field('name',t('اسم الاتفاق','Agreement name'),data.plans.find(p=>p.id==='custom')?.name??'اتفاق مخصص / Custom agreement')}{field('currency',t('رمز العملة','Currency code'),data.plans.find(p=>p.id==='custom')?.currency??'EGP')}{field('branches',t('حد الفروع','Branch limit'),String(data.plans.find(p=>p.id==='custom')?.limits.branches??5),'number')}{field('members',t('حد الأعضاء','Member limit'),String(data.plans.find(p=>p.id==='custom')?.limits.members??1000),'number')}{field('staff',t('حد المستخدمين','Staff limit'),String(data.plans.find(p=>p.id==='custom')?.limits.staff??20),'number')}<fieldset className="commercial-features"><legend>{t('ما تشمله الخطة','What the plan includes')}</legend><label><input type="checkbox" name="feature_pulse" defaultChecked={(data.plans.find(p=>p.id==='custom')?.features?.pulse??true)!==false}/>{t('نبض العضو','Member pulse')}</label><label><input type="checkbox" name="feature_whatsappAutomation" defaultChecked={(data.plans.find(p=>p.id==='custom')?.features?.whatsappAutomation??true)!==false}/>{t('أتمتة واتساب','WhatsApp automation')}</label><label><input type="checkbox" name="feature_gates" defaultChecked={(data.plans.find(p=>p.id==='custom')?.features?.gates??true)!==false}/>{t('بوابات الدخول','Access gates')}</label><label><input type="checkbox" name="feature_sms" defaultChecked={(data.plans.find(p=>p.id==='custom')?.features?.sms??true)!==false}/>{t('رسائل SMS عبر هاتف النادي','SMS via the club phone')}</label></fieldset><p>{t('هذه حدود تشغيل داخلية فقط. كل تفعيل أو صيانة يحتاج عرضًا خاصًا واعتمادًا، ولا تتغير التراخيص القديمة بتعديل هذه الحدود.','Internal operating limits only. Each activation or maintenance renewal requires an individual quotation and approval. Existing license limits are preserved.')}</p><button disabled={busy}>{t('حفظ حدود الاتفاق','Save agreement limits')}</button></form></section><section className="commercial-card" id="activation-requests" hidden={platformTab!=='requests'}><h2>{t('طلبات التفعيل','Activation requests')}</h2><label>{t('حالة الطلب','Request status')}<select value={orderFilter} onChange={e=>setOrderFilter(e.target.value)}><option value="all">{t('كل الطلبات','All requests')}</option>{['pending_review','quote_requested','awaiting_payment','approved','rejected','cancelled'].map(status=><option key={status} value={status}>{statuses[status]}</option>)}</select></label>{data.orders.filter(order=>orderFilter==='all'||order.status===orderFilter).map(order=>orderCard(order))}{!data.orders.some(order=>orderFilter==='all'||order.status===orderFilter)&&<p role="status">{t('لا توجد طلبات بهذه الحالة.','No requests with this status.')}</p>}{morePages.orders&&<button type="button" className="button secondary" onClick={()=>void loadMorePlatform('orders')}>{t('تحميل طلبات أقدم','Load older requests')}</button>}</section><section className="commercial-card" hidden={platformTab!=='settings'}><h2>{t('بيانات البيع والتحويل','Business & transfer details')}</h2><form onSubmit={event=>submit(event,{action:'settings',revision:data.settings?.revision??0})}>{field('company',t('الاسم التجاري','Business name'),data.settings?.payload?.company??'')}{field('support',t('وسيلة الدعم','Support contact'),data.settings?.payload?.support??'','text',false)}{field('instapayAddress',t('عنوان InstaPay للمنصة','Platform InstaPay address'),data.settings?.payload?.instapayAddress??'','text',false)}{field('walletNumber',t('رقم المحفظة الإلكترونية للمنصة','Platform e-wallet number'),data.settings?.payload?.walletNumber??'','text',false)}{['paymentInstructions','terms','privacy'].map(key=><label key={key}>{({paymentInstructions:t('تعليمات التحويل','Transfer instructions'),terms:t('شروط الخدمة','Terms of service'),privacy:t('سياسة الخصوصية','Privacy policy')})[key]}<textarea name={key} rows={5} defaultValue={data.settings?.payload?.[key]??''}/></label>)}<button disabled={busy}>{t('حفظ البيانات','Save details')}</button></form></section><section className="commercial-card" hidden={platformTab!=='activity'}><h2>{t('سجل إدارة المنصة','Platform audit trail')}</h2>{data.events.map(event=><p key={event.id} suppressHydrationWarning><bdi dir="ltr">{event.action}</bdi> · <bdi dir="ltr">{new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(event.at))}</bdi></p>)}{morePages.events&&<button type="button" className="button secondary" onClick={()=>void loadMorePlatform('events')}>{t('تحميل أحداث أقدم','Load older events')}</button>}</section></>:<section className="commercial-card"><h2>{t('تعليمات التحويل والدعم','Transfer instructions & support')}</h2><p style={{whiteSpace:'pre-wrap'}}>{data.settings?.payload?.paymentInstructions||t('سيحدد مسؤول المنصة تعليمات التحويل مع عرض السعر.','The platform administrator will provide transfer instructions with the quotation.')}</p><p>{data.settings?.payload?.support}</p>{data.settings?.payload?.terms&&<details><summary>{t('شروط الخدمة','Terms of service')}</summary><p style={{whiteSpace:'pre-wrap'}}>{data.settings?.payload?.terms}</p></details>}{data.settings?.payload?.privacy&&<details><summary>{t('سياسة الخصوصية','Privacy policy')}</summary><p style={{whiteSpace:'pre-wrap'}}>{data.settings?.payload?.privacy}</p></details>}</section>}
  </>}
  {platform&&<div hidden={platformTab!=='settings'}><AccountCard name={data?.account?.name??''} email={data?.account?.email??''} ar={ar} photo={avatar.photo} uploaded={avatar.uploaded} onPhoto={(photo,uploaded)=>setAvatar({photo,uploaded})}/></div>}
  <PublicFooter en={lang==='en'}/>
 </main>;
}
