import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {authState} from '../../chatgpt-auth';
import ServiceDown from '../../service-down';
import {commercialTransaction} from '../../lib/commercial';
import {context} from '../../lib/server-workspace';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Supported gates and devices | البوابات والأجهزة المدعومة',robots:{index:false,follow:false}};
type Item={name:string;ar:string;en:string;url:string;state:'ok'|'unverified'|'no'};
const relays:Item[]=[
 {name:'Shelly Plus 1',ar:'ريليه Wi-Fi. التوثيق يؤكد أمر Switch.Set بمعامل toggle_after (إرجاع تلقائي بعد ثوانٍ). في إعداد "HTTP مخصص" استخدم GET على /rpc/Switch.Set?id=0&on=true&toggle_after={pulseSec} بعد عنوان الجهاز. شكل GET مأخوذ من اصطلاح Shelly ولم يُجرَّب على جهاز.',en:'Wi-Fi relay. The docs confirm the Switch.Set call with a toggle_after parameter (auto flip-back after seconds). In "Custom HTTP" use GET /rpc/Switch.Set?id=0&on=true&toggle_after={pulseSec} after the device address. The GET form follows Shelly convention and was not tested on a device.',url:'https://shelly-api-docs.shelly.cloud/gen2/0.14/ComponentsAndServices/Switch/',state:'ok'},
 {name:'Tasmota (Sonoff)',ar:'برنامج مفتوح على ريليهات ESP مثل Sonoff. التوثيق يؤكد الأمر http://IP/cm?cmnd=Power%20On وأن Power يعيد تشغيل PulseTime (الإغلاق التلقائي). اضبط PulseTime على الجهاز ثم استخدم GET بالأمر. إن كان للجهاز مستخدم وكلمة مرور تُضاف في العنوان حسب التوثيق.',en:'Open firmware for ESP relays such as Sonoff. The docs confirm http://IP/cm?cmnd=Power%20On and that Power restarts PulseTime (auto switch-off). Set PulseTime on the device, then use GET with that command. If the device has a user and password they go in the URL, as the docs describe.',url:'https://tasmota.github.io/docs/Commands/',state:'ok'},
 {name:'ESPHome',ar:'لوحات ESP بكود خاص. الواجهة المدمجة تتطلب طلب POST (مثل /switch/اسم/turn_on)، وطلب GET لا يعمل لهذه المسارات. اختر POST بنص فارغ في "HTTP مخصص".',en:'DIY ESP boards. The built-in web server needs a POST request (for example /switch/NAME/turn_on); GET does not work for these paths. Choose POST with an empty body in "Custom HTTP".',url:'https://esphome.io/web-api/',state:'ok'},
];
const devices:Item[]=[
 {name:'ZKTeco (ADMS / Push)',ar:'أجهزة البصمة والوجه ترسل الحضور بروتوكول ADMS عبر HTTP (مسارات /iclock/cdata و/iclock/getrequest، وصيغة ATTLOG بأعمدة مفصولة بـ Tab). الوصف من مستودع مجتمعي وليس من ZKTeco. بعض الأجهزة تدعم HTTPS (وثيقة BioSensei تذكر المنفذ 443) وبعضها HTTP فقط، والموديل المحدد غير مؤكد. مدعوم عندنا بتجارب محاكاة فقط ولم يُجرَّب على جهاز حقيقي.',en:'Fingerprint and face terminals send attendance with the ADMS protocol over HTTP (paths /iclock/cdata and /iclock/getrequest, tab-separated ATTLOG lines). The description comes from a community repository, not from ZKTeco. Some devices support HTTPS (the BioSensei doc mentions port 443), others HTTP only; which model does which is not confirmed. Supported here with simulated tests only, never tried on a real device.',url:'https://github.com/Vibhav-Aggarwal/zkteco-adms-server/blob/main/docs/wire-format.md',state:'unverified'},
 {name:'ZKTeco over HTTPS (BioSensei doc)',ar:'وثيقة خدمة أخرى تذكر أن أجهزة ZKTeco تتصل بـ ADMS عبر TLS 1.2+ على المنفذ 443. دليل على أن بعض الأجهزة تدعم HTTPS، لا يحدد الموديلات.',en:'Another service documents ZKTeco devices connecting to ADMS over TLS 1.2+ on port 443. Evidence that some devices support HTTPS; it does not name models.',url:'https://biosensei.io/docs/api/connection/',state:'unverified'},
 {name:'Hikvision',ar:'أجهزة الدخول والوجه تتحدث ISAPI (واجهة HTTP محلية) حسب مستودع مجتمعي. غير مدعوم عندنا الآن: يحتاج وسيطًا يحوّل الأحداث إلى الويب هوك الموقع.',en:'Access and face terminals use ISAPI (a local HTTP API), per a community repository. Not supported here now: it needs a middleware that turns events into the signed webhook.',url:'https://github.com/uchkunr/hikvision-best-practices',state:'no'},
];
const middleware:Item[]=[
 {name:'NGINX reverse proxy',ar:'برنامج مجاني على كمبيوتر في الشبكة المحلية: يستقبل HTTP من الجهاز ويعيد إرساله بـ HTTPS ويضيف المسار الخاص بالجهاز. التوجيه proxy_pass مؤكد في توثيق NGINX. المثال أدناه من تركيبنا ولم يُجرَّب.',en:'Free software on a computer in the local network: it receives plain HTTP from the device, forwards it as HTTPS and adds the device path. The proxy_pass directive is confirmed in the NGINX docs. The example below is our own composition and was not tested.',url:'https://docs.nginx.com/nginx/admin-guide/web-server/reverse-proxy/',state:'unverified'},
 {name:'laravel-zkteco-push',ar:'خادم مفتوح المصدر يستقبل ADMS ويحوّله إلى ويب هوك JSON. صيغته مختلفة عن الويب هوك الموقع عندنا، فيحتاج محوّلًا. لم نجرّبه.',en:'Open-source server that receives ADMS and turns it into JSON webhooks. Its payload differs from our signed webhook, so it needs an adapter. Not tried.',url:'https://github.com/olorunda/laravel-zkteco-push/blob/main/WEBHOOKS.md',state:'unverified'},
];
const label={ok:['مؤكد من التوثيق','Confirmed in the docs'],unverified:['غير مؤكد كليًا','Partly unverified'],no:['غير مدعوم','Not supported']} as const;
const nginx=`server {
  listen 80;
  location /iclock/ {
    proxy_pass https://gymeg.com/api/adms/PASTE_DEVICE_PATH_TOKEN/iclock/;
    proxy_ssl_server_name on;
    proxy_set_header Host gymeg.com;
  }
}`;
async function allowed(){
 const {user:u,outage}=await authState();if(outage)return <ServiceDown/>;if(!u)redirect('/sign-in');
 try{const c=await context();if(c&&!c.support&&['owner','manager'].includes(c.role))return true;}catch{}
 try{return Boolean(await commercialTransaction(u,async(_c,p)=>p));}catch{return false;}
}
export default async function Page({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const {lang}=await searchParams,en=lang==='en';
 if(!await allowed())notFound();
 const t=(a:string,e:string)=>en?e:a;
 const block=(title:string,items:Item[])=><section style={{marginTop:28}}><h2>{title}</h2>{items.map(x=><article key={x.name} style={{margin:'14px 0',padding:'12px 14px',border:'1px solid #ddd',borderRadius:10}}><h3 style={{margin:0}}>{x.name} <small>({label[x.state][en?1:0]})</small></h3><p>{en?x.en:x.ar}</p><p style={{overflowWrap:'anywhere'}}><a href={x.url} target="_blank" rel="noreferrer noopener" dir="ltr">{x.url}</a></p></article>)}</section>;
 return <main dir={en?'ltr':'rtl'} style={{maxWidth:820,margin:'0 auto',padding:'20px 16px 60px',lineHeight:1.8}}>
  <header style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><Link href="/">GymEG</Link><a href={'?lang='+(en?'ar':'en')}>{en?'العربية':'English'}</a></header>
  <h1>{t('البوابات والأجهزة المدعومة','Supported gates and devices')}</h1>
  <p>{t('لمالك المنصة ومالك ومدير النادي فقط. كل الأمثلة من وثائق عامة وليست مجرّبة على أجهزة حقيقية معنا. لا تُحفظ بصمات ولا صور وجوه: فقط رقم الشخص الذي تعرّف عليه الجهاز.','For the platform owner and club owners and managers only. Every example comes from public documentation and was not tried on real hardware by us. No fingerprints or face images are stored, only the person ID the device recognised.')}</p>
  <section><h2>{t('المدعوم اليوم','Supported today')}</h2><ul><li>{t('قارئ باركود USB أو Bluetooth وكاميرا الجهاز.','USB or Bluetooth barcode scanner and the device camera.')}</li><li>{t('فتح بوابة أو ريليه عبر طلب HTTP على الشبكة المحلية من تطبيق Windows (من إصدار 1.1.23).','Opening a gate or relay with an HTTP request on the local network from the Windows app (from version 1.1.23).')}</li><li>{t('استقبال حضور من أجهزة البصمة والوجه عبر ويب هوك موقع أو بروتوكول ZKTeco ADMS. الميزة مقفولة افتراضيًا ولا يعمل جهاز إلا بعد تسجيله وتفعيله.','Receiving attendance from fingerprint and face devices through a signed webhook or the ZKTeco ADMS protocol. Off by default; a device only works after it is registered and enabled.')}</li></ul></section>
  {block(t('ريليهات البوابة (طلب HTTP)','Gate relays (HTTP request)'),relays)}
  {block(t('أجهزة البصمة والوجه','Fingerprint and face devices'),devices)}
  {block(t('وسيط من HTTP إلى HTTPS','HTTP to HTTPS middleware'),middleware)}
  <section style={{marginTop:28}}><h2>{t('مثال إعداد NGINX (غير مجرَّب)','NGINX example (not tested)')}</h2><p>{t('الصق مسار الجهاز من شاشة بيانات الربط بدل PASTE_DEVICE_PATH_TOKEN، ووجّه الجهاز إلى عنوان هذا الكمبيوتر على المنفذ 80.','Paste the device path from the connection details screen in place of PASTE_DEVICE_PATH_TOKEN, and point the device at this computer on port 80.')}</p><pre dir="ltr" style={{overflowX:'auto',background:'#f5f5f5',padding:12,borderRadius:8}}>{nginx}</pre></section>
  <section style={{marginTop:28}}><h2>{t('حدود لا نستطيع إثباتها بدون جهاز','Limits we cannot prove without a device')}</h2><ul><li>{t('اختلاف البرنامج الثابت بين الموديلات (ترتيب الحقول والتوقيت ورموز الحالة).','Firmware differences between models (field order, time zone, status codes).')}</li><li>{t('الأجهزة التي تدعم HTTP فقط تحتاج وسيطًا مثل NGINX أعلاه.','Devices that only speak HTTP need a middleware such as the NGINX above.')}</li><li>{t('بصمات الأجهزة ترسل بعد حدوثها فقط: تُتجاهل السجلات الأقدم من 10 دقائق حتى لا يُعاد تشغيل سجل قديم.','Punches are accepted only when they are new: records older than 10 minutes are ignored so an old log is never replayed.')}</li></ul></section>
 </main>;
}
