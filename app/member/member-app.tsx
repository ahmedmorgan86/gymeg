"use client";
import {egressHeaders} from '../lib/egress-client';
import {reportClientError} from '../lib/error-reporter';
import AutoPushRegistration from '../auto-push-registration';
import {arabicCount,arabicForms} from '../lib/arabic-count';
import {useEffect,useEffectEvent,useRef,useState} from 'react';
import {bottomBarReserve} from '../lib/member-bottom-space.ts';
import {effectiveSeenAt,latestStaffAt,unreadStaffCount} from '../lib/member-unread.ts';
import Image from 'next/image';
import {clubDesignStyle,contrast,presetThemeStyle,validClubDesign} from '../lib/club-design';
import {isGymegShell} from '../lib/biometric-ua';
import {themes} from '../lib/themes';
import {displayDate,displayDateTime,displayTime} from '../lib/display-date';
import type {CSSProperties} from 'react';
import Link from 'next/link';
import {UserRound,Activity,CalendarDays,Dumbbell,WalletCards,QrCode,ArrowUpRight,Globe,ShieldCheck,Users,MessageCircle,RefreshCw,Moon,Sun} from 'lucide-react';
import type {memberView} from '../lib/member-view';
import {trainingText} from '../lib/training';
import {useNetworkStatus,usePreference} from '../use-preference';
import {browserRealtimeClient} from '../lib/realtime-client';
import MemberDashboard from './member-dashboard';
import MemberConsistency from './member-consistency';
import MemberPresence from './member-presence';
import MemberCommunity from './member-community';
import MemberCodeLogin from './member-code-login';
import MemberAssistant from './member-assistant';
import MemberWhatsappCard from './member-whatsapp-card';
import CountUp from './count-up';
import AccountMenu from '../account-menu';
import MemberPinForm from './member-pin-form';
import PinBoxes from './pin-boxes';
import MemberPinDialog from './member-pin-dialog';
import MemberBiometricSignIn from './member-biometric-signin';
import MemberDigitalPass from './member-digital-pass';
import MemberHealthPanel from '../member-health-panel';
import InBodyProgress from '../inbody-progress';
import MemberOnlineCheckout from './member-online-checkout';
import {dispatchPlatformNotification} from '../lib/platform-alerts';
import {messageNotificationBody,unseenIncomingMessages} from '../lib/message-notifications';
import {LogOut} from 'lucide-react';
import './member-design.css';
import {paymentMethodLabel} from '../lib/payment-method';
import {displayMemberPhone} from '../lib/member-phone-format';
type View=ReturnType<typeof memberView>&{selected:string;clubs:{id:string}[];staffPreview?:boolean};
const sections=['profile','training','attendance','health','payments','messages'] as const;
type Section=typeof sections[number];
function BiometricRow({ar,enabled}:{ar:boolean;enabled:boolean}){
 const t=(a:string,e:string)=>ar?a:e;
 const [state,setState]=useState<'on'|'off'|'unsupported'|null>(null);
 const [busy,setBusy]=useState(false);
 const [note,setNote]=useState('');
 useEffect(()=>{if(!enabled)return;
  // In a browser there is no bridge: /__gymeg/biometric is a 404 there, and it painted a red
  // console error on the member page every time the account menu rendered (25 Dec review, item 8).
  // The shells announce themselves in the user agent, so ask only when one of ours is talking.
  if(!isGymegShell(navigator.userAgent)){setState('unsupported');return;}
  let live=true;fetch('/__gymeg/biometric',{cache:'no-store'}).then(r=>r.ok?r.json():null).then((d:{state?:string;ready?:boolean}|null)=>{if(!live)return;if(!d||typeof d.state!=='string'||d.ready===false){setState('unsupported');return;}setState(d.state==='on'?'on':'off');}).catch(()=>{if(live)setState('unsupported');});return()=>{live=false;};},[enabled]);
 if(state===null||state==='unsupported')return null;
 async function disable(){setBusy(true);try{const r=await fetch('/__gymeg/biometric/off',{cache:'no-store'});if(r.ok)setState('off');}finally{setBusy(false);}}
 /**
  * Turning it on from here needs the app to answer /__gymeg/biometric/on. A build that does not
  * have that path yet answers 403, so the row says where to do it instead of pretending the tap
  * worked. Once the app ships the path, the same button enables it in place.
  */
 async function enable(){setBusy(true);setNote('');try{const r=await fetch('/__gymeg/biometric/on',{cache:'no-store'});if(r.ok){const d=await r.json().catch(()=>null) as {state?:string}|null;if(d?.state==='on'){setState('on');return;}}setNote(t('شغّلها من شاشة الدخول في التطبيق.','Turn it on from the app sign-in screen.'));}catch{setNote(t('شغّلها من شاشة الدخول في التطبيق.','Turn it on from the app sign-in screen.'));}finally{setBusy(false);}}
 return <div className="member-biometric-row"><div><b>{t('فتح التطبيق بالبصمة','Fingerprint unlock')}</b><small>{state==='on'?t('مفعّل على هذا الجهاز','On for this device'):note||t('متوقف','Off')}</small></div>{state==='on'?<button type="button" className="button secondary" disabled={busy} onClick={()=>void disable()}>{t('إيقاف','Turn off')}</button>:<button type="button" className="button secondary" disabled={busy} onClick={()=>void enable()}>{t('شغّل البصمة','Turn on fingerprint')}</button>}</div>;
}

export default function MemberApp({previewData,staffRequest}:{previewData?:View;staffRequest?:{member:string;club:string}}){
 // The club's appearance is what a member sees first; their own choice overrides it for
 // them alone, in this browser only, and never touches the club's setting.
 const [savedTheme,setMemberTheme]=usePreference<'club'|'light'|'dark'>('gymos.member-theme','club');
 const themeOverride=savedTheme==='light'||savedTheme==='dark'?savedTheme:undefined;
 const preview=Boolean(previewData),staffMode=Boolean(staffRequest),online=useNetworkStatus();
 const [savedLang,setSavedLang]=usePreference<'ar'|'en'>('gymos.language','ar');
 const ar=savedLang!=='en';const setAr=(next:boolean)=>setSavedLang(next?'ar':'en');
 const [data,setData]=useState<View|null>(previewData??null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(!preview),[tab,setTab]=useState<Section>('profile'),[showPass,setShowPass]=useState(false);
 /** The club's own design decides the member app's appearance when it has one, so the
 /** member theme switch would only be a dead control for those clubs and is not shown. */
 const clubDesign=data?.gym.design&&validClubDesign(data.gym.design)?data.gym.design:undefined;
 /** A club without a saved design still has a preset, and the club's look is what members see. */
 const clubTheme=data?.gym.theme;
 const clubBackground=clubDesign?clubDesign.background:(themes.find(x=>x.id===clubTheme)??themes[0]).bg;
 const clubIsDark=contrast(clubBackground,'#ffffff')>=3;
 const memberTheme=themeOverride??(clubIsDark?'dark':'light');
 // The palette tokens live on html[data-color-mode=...] (design-kit.css:97), not on this <main>. The
 // app only ever set the attribute here, so in the light mode the page background turned light while
 // every card inside kept the dark tokens (24 Dec QA). Mirror the mode onto the root for as long as
 // this screen is mounted, and put back whatever was there when it unmounts.
 useEffect(()=>{const el=document.documentElement,prev=el.getAttribute('data-color-mode');el.setAttribute('data-color-mode',memberTheme);return()=>{if(prev)el.setAttribute('data-color-mode',prev);else el.removeAttribute('data-color-mode');};},[memberTheme]);
 const [phone,setPhone]=useState(''),[pin,setPin]=useState(''),[pinError,setPinError]=useState(''),[choices,setChoices]=useState<{id:string;name:string}[]>([]),[loginMessage,setLoginMessage]=useState('');
 const [selectedBranch,setSelectedBranch]=useState('');
 const [mustChangePin,setMustChangePin]=useState(false),[showPinForm,setShowPinForm]=useState(false);const accountTrigger=useRef<HTMLElement|null>(null);
 const refreshing=useRef<AbortController|null>(null);
 const seenMessageIds=useRef<Set<string>|null>(null);
 const [seenAt,setSeenAt]=useState('');
 // The load path asks which tab is open to decide whether a message that just landed is
 // already on screen. The ref has to follow the tab, or that answer stays "profile"
 // forever and a message read on the thread comes back as a badge when they leave it.
 // It follows after the render, never during it: a load resolves long after the commit,
 // so by the time anything reads the ref it already names the tab on screen.
 const tabRef=useRef(tab);
 useEffect(()=>{tabRef.current=tab;},[tab]);
 const threadSeenKey=data?'gymos.member-thread-seen.v1.'+data.member.phone:'';
 const reportedSeen=useRef('');
 const workerWatch=useRef(false),workerReloading=useRef(false);
 // The read position belongs to the member, not to the device: it is stored on the member
 // record, so a phone that never opened the thread still shows what is waiting and every
 // device agrees. The copy here only covers a write that has not landed yet.
 function markThreadSeen(at:string){if(!threadSeenKey||!at)return;try{localStorage.setItem(threadSeenKey,at);}catch{}setSeenAt(at);if(at===reportedSeen.current)return;reportedSeen.current=at;void fetch('/api/member-messages-seen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({at})}).then(r=>{if(!r.ok)reportedSeen.current='';}).catch(()=>{reportedSeen.current='';});}

 const topbar=useRef<HTMLElement>(null),pass=useRef<HTMLElement>(null),content=useRef<HTMLElement>(null),sequence=useRef(0),scrollArea=useRef<HTMLDivElement>(null),bottomBar=useRef<HTMLElement>(null);
 const t=(a:string,e:string)=>ar?a:e;
 async function load(club=''){
  if(preview)return false;
  // A request left behind by an earlier run must never block the next one: the old guard
  // returned early while one was in flight, so a single stuck request left the member on
  // «جارٍ تجهيز التطبيق…» with nothing on the wire and no way out.
  refreshing.current?.abort();
  const controller=new AbortController();refreshing.current=controller;
  const current=++sequence.current,params=new URLSearchParams();
  if(staffRequest){params.set('member',staffRequest.member);params.set('club',staffRequest.club);}else if(club)params.set('club',club);
  try{const r=await fetch('/api/member-portal?'+params,{cache:'no-store',headers:{...await egressHeaders('user')},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])}),d=await r.json();if(current!==sequence.current)return false;
   setLoading(false);
   if(r.ok){const messages=d.messages??[];const previous=seenMessageIds.current;if(previous===null)seenMessageIds.current=new Set(messages.map((m:{id:string})=>m.id));else{const incoming=unseenIncomingMessages(previous,messages.map((m:{id:string;side:'staff'|'member';text:string})=>({...m,branch:d.branch?.id??''})),'member',d.branch?.id);if(incoming.length&&!staffMode){const latest=incoming[incoming.length-1];const title=t('رسالة جديدة من إدارة النادي','New message from your club');dispatchPlatformNotification(title,messageNotificationBody(latest.text),undefined,'/member',latest.id);}seenMessageIds.current=new Set(messages.map((m:{id:string})=>m.id));}setMustChangePin(false);setData(d);try{const mk='gymos.member-thread-seen.v1.'+d.member.phone;const stored=localStorage.getItem(mk)??'';const marker=effectiveSeenAt(String(d.seenAt??''),stored);if(marker)localStorage.setItem(mk,marker);setSeenAt(marker);/* A message that lands while the member is reading the thread is already on screen, so it must not raise the badge behind them: the tab being open keeps moving the marker. */if(tabRef.current==='messages'){const latest=latestStaffAt(messages as {id:string;text:string;side:'staff'|'member';at:string}[]);if(latest&&latest>marker)markThreadSeen(latest);}}catch{}setMessage('');setLoginMessage('');if(!staffMode&&typeof localStorage!=='undefined'){try{localStorage.setItem('gymos.member-last-view',JSON.stringify(d));}catch{}}return true;}
   if(d.error==='pinChangeRequired'){setMustChangePin(true);setData(null);setMessage('');return false;}setMustChangePin(false);
   setData(null);const errorMessage=d.error==='notLinked'||d.error==='auth'?'':r.status===503?t('بيانات الحساب غير متاحة مؤقتًا. لم نعرض رصيدًا قديمًا. حاول مرة أخرى لاحقًا.','Account records are temporarily unavailable. No old balance is shown. Try again later.'):t('تعذر فتح الملف. راجع صلاحية الدخول وحالة ترخيص النادي.','Cannot open the profile. Check access and club license.');if(staffMode)setMessage(errorMessage);else{setMessage('');setLoginMessage(errorMessage);}
   return r.status===404;
  }catch{if(current===sequence.current){setLoading(false);if(!staffMode&&typeof localStorage!=='undefined'&&!navigator.onLine){try{const cached=localStorage.getItem('gymos.member-last-view');if(cached){setData(JSON.parse(cached) as View);setMessage(t('وضع عدم الاتصال — يتم عرض آخر نسخة محفوظة لكارت الدخول.','Offline mode — showing your last saved pass copy.'));return false;}}catch{}}setData(null);if(staffMode)setMessage(t('تعذر تحديث بيانات العضو. تحقق من الاتصال ثم أعد المحاولة.','Could not load this member. Check the connection and retry.'));else{setMessage('');setLoginMessage(t('تعذر الاتصال بخدمة العضوية. تحقق من الإنترنت ثم حاول تسجيل الدخول مرة أخرى.','Could not connect to the membership service. Check your internet connection and try signing in again.'));}}return false;}finally{if(refreshing.current===controller)refreshing.current=null;}
 }
 async function phoneSignIn(phone:string,pin:string,account=''){sequence.current++;refreshing.current?.abort();refreshing.current=null;setBusy(true);setLoginMessage('');setPinError('');setMessage('');try{const r=await fetch('/api/member-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,pin,...(account?{account}:{})}),signal:AbortSignal.timeout(20000)}),d=await r.json();if(!r.ok){if(!account){setChoices([]);setSelectedBranch('');}// A 503 is the service being down, never a wrong PIN: telling someone their PIN is wrong
    // during an outage sends them to change a code that was correct.
    const rejected=r.status===429?t('محاولات كثيرة؛ انتظر 15 دقيقة.','Too many attempts; wait 15 minutes.'):r.status===503||d.error==='unavailable'?t('الدخول غير متاح الآن. الرقم السري لم يتغيّر ولم يُرفض. جرّب تاني بعد شوية.','Sign-in is unavailable right now. Your PIN was not rejected or changed. Try again in a moment.'):t('راجع رقم الموبايل والرقم السري وحالة عضويتك.','Check your mobile number, PIN and membership status.');setLoginMessage('');setPinError(rejected);return;}if(d.chooseAccount){setChoices(d.chooseAccount);setSelectedBranch('');setPinError('');setLoginMessage(t('رقمك مسجل في أكثر من نادٍ. اختر ناديك لإكمال الدخول.','Your number is registered at more than one club. Choose your club to continue.'));return;}setChoices([]);setSelectedBranch('');await load();}catch{setLoginMessage(t('تعذر الاتصال. أعد المحاولة.','Connection failed. Please retry.'));}finally{setBusy(false);}}
 const init=useEffectEvent(async()=>{if(preview)return;if(!staffMode){if(location.hash){const value=new URLSearchParams(location.hash.slice(1)).get('phone');history.replaceState(null,'',location.pathname+location.search);if(value)setPhone(value);}void (async()=>{try{
      // Registering again on every load is what put the browser in the state it reported on
      // 21 Dec: "Failed to update a ServiceWorker for scope ('https://gymeg.com/member') with
      // script ('Unknown'): The object is in an invalid state." A registration already exists
      // after the first visit, so later loads ask it to update instead of re-registering - and
      // both paths are caught, because a browser-internal update failure is not an app error and
      // must not reach the error reporter as one.
      const existing=await navigator.serviceWorker.getRegistration('/member').catch(()=>null);
      const reg=existing&&existing.active&&existing.active.scriptURL.endsWith('/member-sw.js')
        // A rejected update is not a success: the member is left on the old build, so the failure
        // is recorded on the error board instead of being folded into the registration.
        ? await existing.update().then(()=>existing).catch((failure:unknown)=>{reportClientError('Service worker update failed: '+(failure instanceof Error?failure.message:String(failure)),failure instanceof Error?failure.stack:'');return existing;})
        : await navigator.serviceWorker.register('/member-sw.js',{scope:'/member',updateViaCache:'none'});
      // A deploy replaces the chunks this page was built from. The new worker takes over at
      // once (member-sw.js calls skipWaiting on install), but the page keeps running the old
      // ones and a member with an old session sits on the preparing skeleton for good, with
      // no error anywhere. Reload once, and only once, when control changes hands.
      if(!workerWatch.current){
        workerWatch.current=true;
        // A first visit is not an update: the worker this page just registered claims the page and
        // fires controllerchange, and reloading there would make every first open load twice (the
        // e2e run caught exactly that, as a navigation mid-test). Only a page that already had a
        // worker can be stuck on an old build, so only that page reloads.
        const hadWorker=Boolean(navigator.serviceWorker.controller);
        navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadWorker)return;if(!workerReloading.current){workerReloading.current=true;location.reload();}});
      }
      reg.addEventListener('updatefound',()=>{const installing=reg.installing;installing?.addEventListener('statechange',()=>{if(installing.state==='installed'&&navigator.serviceWorker.controller)void reg.waiting?.postMessage({type:'SKIP_WAITING'});});});
    }catch{}})();}await load();});
// Nothing may leave a member on the preparing skeleton for good. If the first load has produced
 // nothing by the time its own request timeout has passed twice over, say so and let them act.
 useEffect(()=>{if(!loading)return;const id=setTimeout(()=>{setLoading(false);setLoginMessage(ar?'تعذر تجهيز التطبيق في الوقت المتوقع. تحقق من الاتصال ثم اضغط دخول للمحاولة مرة أخرى.':'The app took longer than expected to prepare. Check your connection, then sign in to try again.');},22000);return()=>clearTimeout(id);},[loading,ar]);
 // The sign-in form appears only when the request itself says so: a 401, an error, or the
 // watchdog above. There is no timer that guesses, because a slow answer is not a signed-out
 // member and the PIN screen used to paint over one at the 4s mark.
 useEffect(()=>{const initTimer=setTimeout(()=>void init(),0);return()=>clearTimeout(initTimer);},[]);
 // The header is fixed, so the scrolling area starts below whatever height it really has:
 // at 390 the English light row is taller than the Arabic dark one, and a hardcoded padding
 // either left a gap or let the header cover the first card.
 useEffect(()=>{const el=topbar.current;if(!el)return;const apply=()=>document.documentElement.style.setProperty('--member-header-h',Math.round(el.getBoundingClientRect().height)+'px');apply();const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(apply);observer?.observe(el);window.addEventListener('resize',apply);return()=>{observer?.disconnect();window.removeEventListener('resize',apply);};},[]);
 const selectedClub=data?.selected;
 // Egress: the minute poll asks for the light status shape (about a kilobyte) and merges the
// fields that change, instead of pulling the whole member view again. The full view still
// loads on open, on a tab change, on pull-to-refresh and after every action.
// Egress: before the minute poll pulls the status shape, it asks one question - has the club's
// revision moved - and stops there when the answer is no. A full status read still happens on
// open, on a tab change, on pull-to-refresh, after any action, and every fifth tick as a safety
// net, so nothing a member sees can go stale even if a write did not move the revision.
const lastRevision=useRef<number|null>(null);
const idleTicks=useRef(0);
const poll=useEffectEvent(async()=>{
  if(busy||!navigator.onLine)return;
  const club=selectedClub??'';
  try{
    idleTicks.current=(idleTicks.current+1)%5;
    if(lastRevision.current!==null&&idleTicks.current!==0){
      try{
        const probe=await fetch('/api/member-portal?revision=1'+(club?'&club='+encodeURIComponent(club):''),{cache:'no-store',headers:{...await egressHeaders('timer')},signal:AbortSignal.timeout(8000)});
        if(probe.ok){
          const seen=await probe.json() as {revision?:number|null};
          if(typeof seen.revision==='number'){
            if(seen.revision===lastRevision.current)return;
            lastRevision.current=seen.revision;
          }
        }
      }catch{/* a failed probe falls through to the status read, which is the safe direction */}
    }
    const r=await fetch('/api/member-portal?status=1'+(club?'&club='+encodeURIComponent(club):''),{cache:'no-store',headers:{...await egressHeaders('timer')},signal:AbortSignal.timeout(15000)});
    if(!r.ok){if(r.status===401||r.status===403||r.status===404)void load(club);return;}
    const st=await r.json() as {status?:number;asOf?:string;occupancy?:number;seenAt?:string;issue?:string|null;credit?:number|null;outstanding?:number|null;plan?:string|null};
    if(st?.status!==1)return;
    setData(prev=>prev?({...prev,
      occupancy:typeof st.occupancy==='number'?st.occupancy:prev.occupancy,
      occupancyAsOf:st.asOf??prev.occupancyAsOf,
      seenAt:st.seenAt??prev.seenAt,
      membership:{...prev.membership,
        ...(st.issue!==undefined?{issue:st.issue}:{}),
        ...(typeof st.credit==='number'?{credit:st.credit}:{}),
        ...(typeof st.outstanding==='number'?{outstanding:st.outstanding}:{}),
        ...(st.plan!==undefined?{plan:st.plan}:{})}} as View):prev);
  }catch{/* a failed light poll leaves the last view on screen; the next tick or a pull retries */}
});
 const hasData=Boolean(data);
 // The bar is a real footer row in the current layout, so the page never paints
 // under it. Older shells still float it over the content, so reserve exactly the
 // space it covers, measured, plus the Android system bar inset. A static bar adds
 // nothing, so the page keeps no dead gap.
 useEffect(()=>{
  const sync=()=>{const bar=bottomBar.current,area=scrollArea.current;if(!bar||!area)return;
   // The assistant sits right above the bar, so it is placed from the bar's real top edge
   // instead of a guessed offset: the safe area and a taller bar both move the bar, and a
   // fixed number left a gap on one phone and a collision on another. A sticky bar is a
   // footer row, so it needs no reserve, but it still tells the assistant where its top is.
   document.documentElement.style.setProperty('--member-nav-top',Math.max(0,Math.round(window.innerHeight-bar.getBoundingClientRect().top))+'px');
   const style=window.getComputedStyle(bar);
   if(style.position!=='fixed'&&style.position!=='absolute'){area.style.paddingBottom='';return;}
   // The assistant floats above the bar, so the reserve starts at whichever of the two
   // is higher on screen; otherwise the pill sits on top of the last card for good.
   let top=bar.getBoundingClientRect().top;
   const assistant=area.querySelector('.member-assistant');
   if(assistant){const pill=assistant.getBoundingClientRect();if(pill.height>0&&pill.top<top)top=pill.top;}
   area.style.paddingBottom=bottomBarReserve(window.innerHeight,top)+'px';};
  sync();
  window.addEventListener('resize',sync);
  window.addEventListener('orientationchange',sync);
  return()=>{window.removeEventListener('resize',sync);window.removeEventListener('orientationchange',sync);};
 },[tab,hasData]);
 // Poll cadence: the club's realtime channel is the path, the poll is only the fallback.
 // The server broadcasts every saved change to club:<tenant>:workspace, so a subscribed tab
 // needs no timer at all; when the socket is down the poll is five minutes apart. Neither runs
 // while the app is in the background — coming back to the tab, the Refresh button and any
 // action still fetch at once. Egress: the portal answer is the whole member view (~82 KB
 // compressed), so a 60 s timer cost one open member about 5 MB an hour for nothing.
 useEffect(()=>{
  if(preview||!selectedClub)return;
  const onFocus=()=>{if(document.visibilityState==='visible')poll();};
  const tenant=String(selectedClub).replace(/^tenant:/,'');
  const client=browserRealtimeClient();
  let live=false;
  const channel=client&&tenant?client.channel('club:'+tenant+':workspace'):null;
  if(channel){
   channel.on('broadcast',{event:'workspace.updated'},()=>{if(document.visibilityState==='visible')poll();});
   channel.subscribe(status=>{live=status==='SUBSCRIBED';});
  }
  const timer=setInterval(()=>{if(live||document.visibilityState!=='visible')return;poll();},300000);
  window.addEventListener('focus',onFocus);window.addEventListener('online',onFocus);document.addEventListener('visibilitychange',onFocus);
  return()=>{clearInterval(timer);channel?.unsubscribe();window.removeEventListener('focus',onFocus);window.removeEventListener('online',onFocus);document.removeEventListener('visibilitychange',onFocus);};
 },[preview,selectedClub]);
 async function signOut(){setBusy(true);try{const r=await fetch('/api/member-session',{method:'DELETE'});if(!r.ok)throw Error();if(typeof localStorage!=='undefined'){try{localStorage.removeItem('gymos.member-last-view');}catch{}}sequence.current++;refreshing.current?.abort();refreshing.current=null;seenMessageIds.current=null;setMustChangePin(false);setShowPinForm(false);setData(null);setShowPass(false);setMessage('');setLoginMessage('');}catch{setMessage(t('تعذر تسجيل الخروج. أعد المحاولة.','Sign-out failed. Please retry.'));}finally{setBusy(false);}}
 function pinChanged(){refreshing.current?.abort();refreshing.current=null;sequence.current++;setMustChangePin(false);setShowPinForm(false);void load();}
 const money=(minor:number)=>new Intl.NumberFormat(ar?'ar-EG-u-nu-latn':'en-GB',{style:'currency',currency:data?.gym.currency??'EGP'}).format(minor/100);
 const dateTime=(stamp:string)=>displayDateTime(stamp,ar,data?.gym.timezone??'Africa/Cairo');
 const clockTime=(stamp:string)=>displayTime(stamp,ar,data?.gym.timezone??'Africa/Cairo');
 const sameMinute=(a:string,b:string)=>Math.floor(Date.parse(a)/60000)===Math.floor(Date.parse(b)/60000);
 function navigate(section:Section){setTab(section);if(section==='messages'&&data)markThreadSeen(latestStaffAt((data.messages??[]) as {id:string;text:string;side:'staff'|'member';at:string}[]));setShowPass(false);requestAnimationFrame(()=>content.current?.scrollIntoView({block:'start',behavior:'instant'}));}
 const names={profile:t('بياناتي','My profile'),health:t('قياساتي','Measurements'),attendance:t('حضوري','Attendance'),training:t('تدريبي','Training'),payments:t('مدفوعاتي','Payments'),messages:t('رسائلي','Messages')};
 const navNames={profile:t('بياناتي','Profile'),training:t('تدريبي','Train'),attendance:t('حضوري','Visits'),health:t('قياساتي','Health'),payments:t('مدفوعات','Wallet'),messages:t('رسائلي','Chat')};
 return <main className={"member-mobile-app feature-panel "+(clubDesign?"club-custom-design":"")} data-color-mode={memberTheme} data-pass={showPass?"open":undefined} style={{'--ink':'var(--pt-text)','--text':'var(--pt-text)','--sub':'var(--pt-muted)','--muted':'var(--pt-muted)','--bg':'var(--pt-background)','--background':'var(--pt-background)','--surface':'var(--pt-panel)','--surface-soft':'var(--pt-panel-raised)','--line':'var(--pt-line)',...clubDesignStyle(clubDesign),...(clubDesign?{}:presetThemeStyle(clubTheme)),...(themeOverride?{'--ink':'var(--pt-text)','--text':'var(--pt-text)','--sub':'var(--pt-muted)','--muted':'var(--pt-muted)','--bg':'var(--pt-background)','--background':'var(--pt-background)','--surface':'var(--pt-panel)','--surface-soft':'var(--pt-panel-raised)','--line':'var(--pt-line)'}:{})} as CSSProperties & Record<`--${string}`,string|number>} data-club-motion={data?.gym.design?.motion===false?"off":undefined} dir={ar?'rtl':'ltr'}>
  <header className="member-topbar" ref={topbar}><div className="member-brand"><span className="member-mark" aria-hidden="true">{data?.gym.logo?<Image src={data.gym.logo} width={42} height={42} unoptimized alt=""/>:<Image src="/icons/members-192.png" width={42} height={42} unoptimized alt=""/>}</span><h1 dir="auto" title={data?.gym.name??'GymEG'}>{data?.gym.name??'GymEG'}</h1></div><div className="member-display-controls">{!preview&&!staffMode&&data&&<AccountMenu initial={(data.member.name||'?').trim().charAt(0)} photo={data.member.photo??null} photoFromAccount={false} ar={ar} onSettings={()=>navigate('profile')} onChangePin={trigger=>{accountTrigger.current=trigger;setShowPinForm(true);}} biometric={<BiometricRow ar={ar} enabled={!preview}/>} onSignOut={()=>void signOut()}/>}<button type="button" role="switch" aria-checked={memberTheme==='dark'} aria-label={memberTheme==='dark'?t('الوضع الليلي','Night mode'):t('الوضع النهاري','Day mode')} title={memberTheme==='dark'?t('الوضع الليلي','Night mode'):t('الوضع النهاري','Day mode')} className="member-theme-switch" onClick={()=>setMemberTheme(memberTheme==='dark'?'light':'dark')}><span className="member-switch-track" aria-hidden="true"><span className="member-switch-knob"/></span><span className="member-theme-icon" aria-hidden="true">{memberTheme==='dark'?<Sun size={16}/>:<Moon size={16}/>}</span></button><button aria-label={t('تغيير اللغة','Switch to Arabic')} title={t('تغيير اللغة','Switch to Arabic')} className="button secondary member-lang" onClick={()=>setAr(!ar)}><Globe size={16}/><span className="member-lang-text">{ar?'English':'عربي'}</span></button></div></header>
  <div ref={scrollArea} className="member-app-scroll" role="region" aria-label={t('محتوى حساب العضو','Member account content')}>
  
  {preview&&<section className="member-preview-notice" role="note"><b>{t('معاينة تطبيق العضو — بيانات وهمية','Member app preview — fictional data')}</b><p>{t('معاينة للشكل فقط. الكارت والأعداد للتوضيح ولا يسجلان حضورًا.','Visual preview only. The pass and counts are illustrative and cannot check in.')}</p><a href="/member">{t('الدخول ببياناتك الحقيقية','Sign in to your real records')}</a></section>}
  {staffMode&&<section className="member-preview-notice" role="note"><b>{t('عرض إداري لبيانات العضو الحقيقية — للقراءة فقط','Administrative view of real member records — read only')}</b><p>{t('هذا العرض يستخدم صلاحياتك الإدارية، ولا يربط حسابك بالعضو.','This view uses your staff permissions and does not link your account to the member.')}</p><Link href="/?workspace=1">{t('العودة لإدارة النادي','Back to club management')}</Link></section>}
  {!preview&&!online&&<p className="member-offline-state" role="status">{t('الاتصال غير متاح. البيانات المعروضة من آخر تحديث؛ الأعداد والحالة قد تكون تغيرت.','You are offline. Showing the last refresh; counts and status may have changed.')}</p>}
  {message&&data&&<div role="status" className="operation-notice member-error-state"><p>{message}</p><button className="button secondary" disabled={busy} onClick={()=>void load(selectedClub??'')}><RefreshCw size={16}/>{t('إعادة المحاولة','Try again')}</button></div>}{loading&&<section className="member-loading" role="status" aria-label={t('جارٍ تجهيز التطبيق','Preparing the app')}><div/><div/><div/><p>{t('جارٍ تجهيز التطبيق…','Preparing the app…')}</p></section>}
  {!preview&&!loading&&!data&&!mustChangePin&&<section className="card member-login"><span className="member-login-icon"><QrCode size={32}/></span><h2>{staffMode?t('الدخول الإداري مطلوب','Staff access required'):t('تسجيل الدخول','Sign in')}</h2><p>{staffMode?t('سجل الدخول بحساب إدارة النادي لعرض العضو.','Sign in with your staff account to view this member.'):t('ادخل برقم موبايلك وكود يوصلك على واتساب النادي.','Sign in with your mobile number and a code that arrives on the club WhatsApp.')}</p>
   {staffMode?<>{message&&!data&&<p role="alert" className="member-login-error">{message}</p>}<Link className="button primary" href="/sign-in">{t('دخول إدارة النادي','Staff sign-in')}</Link></>:<><MemberCodeLogin ar={ar} onSignedIn={()=>{void load();}} phone={phone} onPhoneChange={value=>{setPhone(value);setChoices([]);setSelectedBranch('');setLoginMessage('');setPinError('');}}/>
   {loginMessage&&<p role="alert" className="member-login-error">{loginMessage}</p>}
   {/* One number, two doors: the code above and the PIN here. The PIN form used to hide behind a
       <details> disclosure with its own second phone field, so a member typed the number twice and
       the form was invisible until the arrow was clicked (25 Dec review — a member could not sign in).
       It is open now, and it reads the number from the field above. */}
   <form className="member-pin-fallback" method="post" onSubmit={e=>{e.preventDefault();void phoneSignIn(phone,pin,selectedBranch);}}>
    <p className="member-pin-heading">{t('أو الدخول برقم الموبايل والرقم السري','Or sign in with your mobile number and PIN')}</p>
    <PinBoxes ar={ar} label={t('الرقم السري / كلمة المرور','PIN / Password')} autoComplete="current-password" disabled={busy} error={pinError} onChange={value=>{setPin(value);if(value)setPinError('');}}/><small className="member-login-hint">{t('6 أرقام · يختلف عن رقم الكارت','6 digits · different from your card number')}</small>
    {choices.length>0&&<label>{t('اختيار النادي','Choose your club')}<select name="account" value={selectedBranch} onChange={e=>{setSelectedBranch(e.target.value);setLoginMessage('');}} required><option value="">{t('اختر النادي','Choose your club')}</option>{choices.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
    <button className="button primary" disabled={busy||!phone.trim()}>{busy?t('جارٍ الدخول…','Signing in…'):choices.length>0?t('تأكيد النادي والدخول','Confirm club and sign in'):t('دخول','Sign in')}<ArrowUpRight size={20}/></button>
   </form></>}
   <MemberBiometricSignIn ar={ar} busy={busy} onBusy={setBusy} onSignedIn={()=>{void load();}}/>
   <p className="member-login-help" style={{marginTop:'12px',fontSize:'0.85rem'}}>{t('نسيت الرقم السري؟ تواصل مع استقبال ناديك لإعادة تعيينه.','Forgot your PIN? Ask your club reception to reset it.')}</p>
   <p className="member-login-help" style={{marginTop:'6px',fontSize:'0.85rem'}}>{t('صاحب نادٍ أو مدير؟','Club owner or manager?')} <Link href="/sign-in">{t('دخول إدارة النادي','Club management sign-in')}</Link></p>
   <div className="member-legal-links" style={{display:'flex',gap:'14px',justifyContent:'center',flexWrap:'wrap',marginTop:'8px',fontSize:'0.85rem'}}><Link href={'/member/guide'+(ar?'':'?lang=en')}>{t('الدليل','Guide')}</Link><Link href={'/terms'+(ar?'':'?lang=en')}>{t('شروط الخدمة','Terms of Service')}</Link><Link href={'/privacy'+(ar?'':'?lang=en')}>{t('سياسة الخصوصية','Privacy Policy')}</Link></div>


  </section>}
  {mustChangePin&&!staffMode&&<><MemberPinForm ar={ar} mandatory onChanged={pinChanged}/><button className="button secondary" disabled={busy} onClick={()=>void signOut()}>{t('تسجيل الخروج','Sign out')}</button></>}
  {data&&<>
   <MemberPresence data={data} ar={ar}/>
   {tab==='profile'&&<section className="member-hero"><div className="member-hero-label"><span className="member-status"><ShieldCheck size={15}/>{data.membership.issue===null?t('العضوية سارية','MEMBERSHIP ACTIVE'):data.membership.issue==='frozen'?t('العضوية مجمدة','MEMBERSHIP FROZEN'):data.membership.issue==='quota'?t('اكتملت الزيارات المتاحة','VISIT LIMIT REACHED'):t('راجع حالة الاشتراك','CHECK MEMBERSHIP')}</span><span>GymEG</span></div><p className="member-greeting">{t('أهلًا بك،','Welcome back,')}</p><div className="member-identity">{data.member.photo&&<Image src={data.member.photo} width={64} height={64} unoptimized alt={t('صورتك الشخصية','Your profile photo')}/>}<h2>{trainingText(data.member.name,ar)}</h2></div><p className="member-branch">{trainingText(data.branch?.name??'',ar)}</p><div className="member-hero-bottom"><div><small>{t('الاشتراك حتى','VALID THROUGH')}</small><b dir="ltr">{data.member.awaitingSubscription?t('بانتظار باقة','Awaiting package'):displayDate(data.membership.summary.currentEnd)}</b>{data.membership.summary.renewedTo&&<small className="member-renewed-note">{t('مجدد حتى','Renewed to')} <bdi dir="ltr">{displayDate(data.membership.summary.renewedTo)}</bdi></small>}{data.membership.summary.terms.length>1&&<small className="member-terms-note">{t('فترات الاشتراك','Terms')}: {data.membership.summary.terms.slice(0,3).map((x,n)=><span key={n}>{n>0?' · ':''}<bdi dir="ltr">{displayDate(x.start)} → {displayDate(x.end)}</bdi>{x.state==='scheduled'?' ('+t('مجدولة','scheduled')+')':''}</span>)}</small>}</div><button className="member-pass-button" aria-expanded={showPass} onClick={()=>{setShowPass(!showPass);if(!showPass)requestAnimationFrame(()=>pass.current?.scrollIntoView({block:"start",behavior:"instant"}));}}><QrCode size={22}/>{showPass?t('إخفاء الكارت','Hide pass'):t('كارت الدخول','Open my pass')}<ArrowUpRight size={19}/></button></div></section> }
   {!preview&&!staffMode&&<MemberAssistant data={data} ar={ar}/>}
   {/* The overview, the live note and «ملخص يومك» belong to «بياناتي»: they are that tab's opening,
       not a header. Rendered outside the tab condition they sat above every tab, so «تدريبي» and
       «حضوري» opened with ~675px of someone else's content and the tab's own card started at y≈870
       (25 Dec review, #7). */}
   {tab==='profile'&&<>
   <div className="member-overview"><div><span className="member-stat-icon"><Users size={21}/></span><div><small>{t('تقدير المتواجدين بفرعك','ESTIMATED IN YOUR BRANCH')}</small><strong><CountUp value={data.occupancy}/><small>{t('شخص',data.occupancy===1?'person':'people')}</small></strong></div></div><div><span className="member-stat-icon"><CalendarDays size={21}/></span><div><small>{t('زيارات مسجلة','RECORDED VISITS')}</small><strong>{ar?arabicCount(data.visits.length,arabicForms.visit):<>{data.visits.length}<small>{data.visits.length===1?'visit':'visits'}</small></>}</strong></div></div></div>
   <p className="member-live-note"><span/>{preview?t('أعداد توضيحية في المعاينة','Illustrative counts in this preview'):t(`تحديث لحظي · يُحتسب العضو حاضراً حتى ${arabicCount(data.autoExitMinutes??120,arabicForms.minute)} من آخر دخول أو حتى تسجيل خروجه`,`Updates live · a member counts as present until checked out or ${data.autoExitMinutes??120} minutes after check-in`)}</p>
   <MemberDashboard data={data} ar={ar} onPass={()=>setShowPass(true)} onNavigate={navigate}/>
   {!preview&&<div className="member-sync-status"><small>{t('آخر تحديث','Last updated')}: {dateTime(data.occupancyAsOf)}</small><button className="text-button" disabled={busy} onClick={()=>void load(data.selected)}><RefreshCw size={15}/>{t('تحديث','Refresh')}</button></div>}
   </>}
   {showPass&&<div className="member-pass-backdrop" role="dialog" aria-modal="true" aria-label={t('كارت الدخول الخاص بك','Your entry pass')} onClick={()=>setShowPass(false)}><section ref={pass} className="card member-pass-panel" onClick={e=>e.stopPropagation()}><div className="member-pass-head"><h2>{t('كارت الدخول الخاص بك','Your entry pass')}</h2><button type="button" className="button secondary" onClick={()=>setShowPass(false)} aria-label={t('إغلاق','Close')}>{t('إغلاق','Close')}</button></div>{data.member.card?<MemberDigitalPass key={data.member.card} member={data.member} gym={data.gym.name} logo={data.gym.logo} branch={data.branch?.name??''} ar={ar} theme={data.gym.theme} design={data.gym.design}/>:<p>{t('اطلب إصدار كارت من إدارة النادي.','Ask the club to issue your pass.')}</p>}</section></div>}
   <section ref={content} className="card member-content" key={tab}><div className="member-section-title"><small>{t('حسابك مع ناديك','MY GYM / MY PROGRESS')}</small><h2>{names[tab]}</h2></div>
    {tab==='profile'&&<><div className="member-profile-facts"><p><small>{t('رقم الموبايل','Mobile')}</small><bdi>{displayMemberPhone(data.member.phone)||'—'}</bdi></p>{data.member.membershipNumber&&<p><small>{t('رقم العضوية','Member number')}</small><bdi dir="ltr">{data.member.membershipNumber}</bdi></p>}<p>{t('الفرع','Branch')}: {trainingText(data.branch?.name??'',ar)}</p><p>{t('الشيفت','Shift')}: {data.shift?trainingText(data.shift.name,ar)+' · '+data.shift.start+' - '+data.shift.end:t('بدون شيفت','No shift')}</p><p>{t('بداية العضوية','Joined')}: <bdi dir="ltr">{displayDate(data.member.joined)}</bdi></p><p>{t('الاشتراك حتى','Valid through')}: {data.member.awaitingSubscription?t('بانتظار باقة','Awaiting package'):<bdi dir="ltr">{displayDate(data.member.expires)}</bdi>}</p>{data.membership.plan&&<p>{t('الباقة','Plan')}: {trainingText(data.membership.plan,ar)}</p>}</div>{data.membership.periods.length>0&&<details className="member-terms"><summary>{t('فترات الاشتراك','Membership terms')}</summary><h3>{t('فترات الاشتراك','Membership terms')}</h3>{data.membership.periods.map(p=><p key={p.id}><bdi dir="ltr">{p.start} → {p.end}</bdi> · {p.cancelled?t('مستبدل','Replaced'):p.start>data.occupancyAsOf.slice(0,10)?t('مجدول','Scheduled'):p.end<data.occupancyAsOf.slice(0,10)?t('سابق','Past'):t('ساري','Current')}</p>)}</details>}{!preview&&!staffMode&&<MemberWhatsappCard ar={ar} readOnly={false}/>}
{/* bookings */}
<h3>{t('حجوزاتي وحصصي','My bookings & classes')}</h3>{!data.classes.length&&<p>{t('لا توجد حجوزات مسجلة.','No recorded bookings.')}</p>}{data.classes.map(c=><article key={c.id}><b>{trainingText(c.title,ar)}</b><p>{dateTime(c.at)} · {c.cancelled?t('ملغاة','Cancelled'):c.waiting?t('قائمة الانتظار','Waitlist'):t('محجوزة','Booked')}</p><small>{c.coach}</small></article>)}{data.coaching.map((c,i)=><article key={i}><b>{trainingText(c.title,ar)}</b><p>{c.coach} · {dateTime(c.at)}</p></article>)}</>}
    {tab==='messages'&&<MemberCommunity data={data} ar={ar} readOnly={preview||staffMode} onRefresh={()=>load(data.selected)}/>}
    {tab==='health'&&<><MemberHealthPanel member={data.member} ar={ar} canEdit={false} busy={false} today={data.occupancyAsOf.slice(0,10)} mutate={async()=>false}/><h3>{t('سجل قياسات InBody والتقدم','InBody & Progress Measurements')}</h3><InBodyProgress measurements={data.member.measurements??[]} ar={ar}/>{[...(data.member.measurements??[])].reverse().map(v=><article className="profile-history" key={v.day}><b>{displayDate(v.day)}</b><p>{v.weight} kg{v.waist?` · ${v.waist} cm`:''}{typeof v.bodyFat==='number'?` · ${v.bodyFat}% ${t('دهون','fat')}`:''}{typeof v.muscleMass==='number'?` · ${v.muscleMass} kg ${t('عضلات','muscle')}`:''}{typeof v.bmi==='number'?` · BMI ${v.bmi}`:''}</p><p>{v.note}</p></article>)}{!data.member.health&&!data.member.vitals?.length&&!data.member.measurements?.length&&<p>{t('لم تُسجل قياسات بعد.','No measurements recorded yet.')}</p>}</>}
    {tab==='attendance'&&<><MemberConsistency days={data.visits.map(v=>v.day)} now={data.occupancyAsOf} timeZone={data.gym.timezone} ar={ar}/>{data.visits.slice().reverse().map(v=><article key={v.id}><b>{t('دخول: ','Checked in: ')}{dateTime(v.activeAt??v.at)}</b><p>{v.leftAt?t('خروج: ','Checked out: ')+(sameMinute(v.activeAt??v.at,v.leftAt)?clockTime(v.leftAt):dateTime(v.leftAt)):Date.parse(data.occupancyAsOf)-Date.parse(v.activeAt??v.at)>=(data.autoExitMinutes??120)*60000?t('انتهت مدة الزيارة','Visit window elapsed'):t('داخل النادي','Checked in')}</p>{v.sessions&&v.sessions.length>1&&<small className="member-visit-session-count">{ar?arabicCount(v.sessions.length,{one:'جلسة واحدة',two:'جلستان',few:'جلسات',many:'جلسة'})+t(' داخل هذه الزيارة',' in this visit'):`${v.sessions.length} sessions in this visit`}</small>}{v.sessions?.map((s,i)=><small key={i}>{dateTime(s.at)} → {dateTime(s.leftAt)}</small>)}</article>)}</>}
    {tab==='training'&&<>{Boolean(data.achievements?.length)&&<section><h3>{t('إنجازاتي وبطولاتي','My achievements & competitions')}</h3>{data.achievements.map((a,i)=><article key={i}><b>{a.title}</b><p>{displayDate(a.date)} · {a.sport} · {a.division} · {t('المركز','Rank')} {a.rank}</p></article>)}</section>}{!data.programs.length&&<p>{t('لم يحدد المدرب برنامجًا بعد.','No program assigned by your coach yet.')}</p>}{data.programs.map(p=><article key={p.id}><h3>{trainingText(p.name,ar)}</h3>{data.assignments.filter(a=>a.program===p.id).map(a=><p key={a.id}>{displayDate(a.start)} → {a.end?displayDate(a.end):'—'} · {a.active?t('نشط','Active'):t('متوقف','Stopped')}</p>)}{p.days.map((d,i)=><details className="member-workout-day" key={i}><summary>{trainingText(d.name,ar)}<small>{d.rest?t('راحة','Rest'):d.exercises.length+' '+t('تمارين','exercises')}</small></summary>{d.rest?<p>{t('راحة','Rest')}</p>:d.exercises.map((x,j)=><p key={j}>{trainingText(x.name,ar)}{x.sets!==null?` · ${x.sets} ${t('مجموعات','sets')}`:''}{x.reps?` · ${x.reps} ${t('تكرارات','reps')}`:''}{x.weight!==null?` · ${x.weight} kg`:''}{x.minutes!==null?` · ${x.minutes} min`:''}<small>{trainingText(x.notes,ar)}</small></p>)}</details>)}</article>)}<h3>{t('سجل التدريب','Training history')}</h3>{!data.sessions.length&&<p>{t('لا توجد جلسات مسجلة.','No logged sessions.')}</p>}{data.sessions.map(s=><article key={s.id}><b>{s.date}</b><p>{t('اليوم','Day')} {s.day+1} · {s.sets?.length??0} {t('مجموعة مسجلة','logged sets')}</p><small>{s.note}</small></article>)}</>}
    {tab==='payments'&&<>{data.onlinePayment?.enabled&&<MemberOnlineCheckout plans={data.onlinePayment.plans} defaultProvider={data.onlinePayment.provider} instapayAddress={data.onlinePayment.instapayAddress} walletNumber={data.onlinePayment.walletNumber} currency={data.gym.currency} clubId={data.selected} ar={ar} readOnly={preview||staffMode}/>}<div className="member-balance"><small>{t('المتبقي في الفواتير','OUTSTANDING INVOICES')}</small><strong><CountUp value={data.membership.outstanding} format={money}/></strong><p>{t('رصيد مقدم متاح','Available advance credit')}: {money(data.membership.credit)}</p></div>{!data.payments.length&&!data.invoices.length&&<p>{t('لا توجد معاملات مسجلة.','No transactions recorded.')}</p>}{data.invoices.map(i=><article key={i.id}><b>{trainingText(i.title,ar)}</b><p>{t('إجمالي الفاتورة','Invoice total')}: {money(i.total)} · {i.voided?t('ملغاة','Voided'):displayDate(i.due)}</p></article>)}{data.payments.map(p=><article key={p.id}><b>{t('دفعة','Payment')} · {money(p.minor)}{p.voided&&<span className="member-tag-void">{t('ملغاة','Voided')}</span>}</b><p>{displayDate(p.day)} · {p.voided?t('ملغى','Voided'):paymentMethodLabel(p.method,ar)}</p></article>)}</>}
   </section>
   {data.clubs.length>1&&<label>{t('تغيير النادي','Switch club')}<select value={data.selected} onChange={e=>{setData(null);setShowPass(false);void load(e.target.value);}}>{data.clubs.map((c,i)=><option key={c.id} value={c.id}>{t('عضوية النادي','Club membership')} {i+1}</option>)}</select></label>}
   {!staffMode&&!preview&&showPinForm&&<MemberPinDialog ar={ar} close={()=>setShowPinForm(false)} onChanged={pinChanged} restoreTo={accountTrigger}/>}

   <div className="member-legal-links" style={{display:'flex',gap:'14px',justifyContent:'center',flexWrap:'wrap',marginTop:'12px',fontSize:'0.85rem'}}><Link href={'/member/guide'+(ar?'':'?lang=en')}>{t('الدليل','Guide')}</Link><Link href={'/terms'+(ar?'':'?lang=en')}>{t('شروط الخدمة','Terms of Service')}</Link><Link href={'/privacy'+(ar?'':'?lang=en')}>{t('سياسة الخصوصية','Privacy Policy')}</Link></div>
  </>}


 </div>
 {data&&!preview&&!staffMode&&<AutoPushRegistration/>}
 {data&&(<nav ref={bottomBar} className="member-bottom-nav" aria-label={t('أقسام حساب العضو','Member sections')}>{sections.map(x=>{const Icon={profile:UserRound,health:Activity,attendance:CalendarDays,training:Dumbbell,payments:WalletCards,messages:MessageCircle}[x];const staffMsgs=x==='messages'?(tab==='messages'?0:unreadStaffCount((data.messages??[]) as {id:string;text:string;side:'staff'|'member';at:string}[],seenAt)):0;return <button key={x} aria-label={x==='messages'&&staffMsgs>0?`${names[x]} · ${t(`${staffMsgs} رسائل جديدة`,`${staffMsgs} new messages`)}`:names[x]} onClick={()=>navigate(x)} aria-current={tab===x?'page':undefined} className={tab===x?'selected':''} style={{position:'relative'}}><Icon size={22} strokeWidth={2}/><span>{navNames[x]}</span>{x==='messages'&&staffMsgs>0&&tab!=='messages'&&<span aria-hidden="true" style={{position:'absolute',top:'2px',insetInlineEnd:'10px',minWidth:'16px',height:'16px',padding:'0 4px',borderRadius:'999px',background:'#a855f7',color:'#fff',fontSize:'13px',fontWeight:700,lineHeight:'16px',textAlign:'center'}}>{staffMsgs}</span>}</button>;})}</nav>)}
 </main>;
}
