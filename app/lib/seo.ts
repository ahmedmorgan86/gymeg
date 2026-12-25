import type {Metadata} from 'next';
import {planPriceText} from './plan-catalogue.ts';
import {TRIAL_DAYS} from './licensing.ts';
export function siteOrigin(){const value=process.env.NEXT_PUBLIC_SITE_URL??'https://gymeg.com';const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('NEXT_PUBLIC_SITE_URL must be an HTTPS origin');return url.origin;}
export const publicContentUpdated='2026-12-11';
export const publicPaths=['/','/en','/about','/features','/en/features','/pricing','/en/pricing','/en/about','/downloads','/en/downloads','/demo','/terms','/en/terms','/privacy','/en/privacy'] as const;
/** The public pages that exist under /en as their own route. Everything else publishes its
 *  English on the same path with ?lang=en (/demo, /contact, /windows-install), which is why the
 *  language chip cannot be one site-wide guess: /en/demo does not exist, and /en/contact returns 404.
 *  Measured 24 December 2026: the chip on /en/pricing went to / and the chip on /pricing went to
 *  /en/about, so a reader who asked for Arabic on the pricing page landed on the home page. */
export const englishTwins=['/about','/features','/faq','/pricing','/downloads','/terms','/privacy'] as const;

/** The address of the same page in the other language. `en` is the language of the page you are
 *  standing on, so the result is the counterpart, never the site root. */
export function languageCounterpart(pathname:string,en:boolean):string{
 const clean=(pathname||'/').split('?')[0].replace(/\/+$/,'')||'/';
 const bare=clean==='/en'?'/':clean.startsWith('/en/')?clean.slice(3):clean;
 if(en)return bare;
 if(bare==='/')return '/en';
 return (englishTwins as readonly string[]).includes(bare)?'/en'+bare:bare+'?lang=en';
}

export function indexingAllowed(){return !process.env.VERCEL_ENV||process.env.VERCEL_ENV==='production';}
const shareImage='/images/gymeg-share-20261201.png';
/** The home page, in each language. `/en` is the English home, not a copy of `/en/about`: it used
 *  to declare /en/about as its canonical, which told Google the English home was a duplicate of the
 *  about page and gave it no reason to index it (measured 22 December 2026). */
export function homeMetadata(en=false):Metadata{
 const origin=siteOrigin(),path=en?'/en':'/';
 const title=en?'Gym Management Software for Gyms in Egypt | GymEG':'برنامج إدارة الجيم في مصر | اشتراكات وحضور وتحصيل | GymEG';
 const description=en?'Gym management software for gyms in Egypt: members, memberships, attendance, collections and branches on Windows, web and Android. 14-day free trial.':'برنامج إدارة الجيمات وصالات الجيم: الأعضاء والاشتراكات والحضور والتحصيل والفروع على Windows والويب و Android. تجربة 14 يومًا ثم باقات بالجنيه.';
 const shareTitle=en?'GymEG — YOUR GYM. ONE SYSTEM.':'GymEG | قوة الإدارة في إيدك';
 return{metadataBase:new URL(origin),title,description,robots:{index:indexingAllowed(),follow:true},alternates:{canonical:origin+path,languages:{ar:origin+'/',en:origin+'/en','x-default':origin+'/'}},openGraph:{type:'website',siteName:'GymEG',title:shareTitle,description,url:origin+path,locale:en?'en_US':'ar_EG',alternateLocale:[en?'ar_EG':'en_US'],images:[{url:origin+shareImage,width:1200,height:630,alt:shareTitle}]},twitter:{card:'summary_large_image',title:shareTitle,description,images:[origin+shareImage]}};
}

/** The about page, in each language. `/about` used to declare the home page as its canonical. */
export function aboutMetadata(en=false):Metadata{
 const origin=siteOrigin(),path=en?'/en/about':'/about';
 const title=en?'About GymEG | The company behind the club system':'عن GymEG | الشركة اللي ورا نظام إدارة النادي';
 const description=en?'Who builds GymEG, where it runs, how support works and how the club data is kept, in Arabic and English for Egyptian clubs.':'مين بيبني GymEG، وفين بيشتغل، وإزاي الدعم شغال، وإزاي بيانات النادي محفوظة، بالعربي والإنجليزي لأندية مصر.';
 const shareTitle=en?'About GymEG':'عن GymEG';
 // 25 December 2026: /about and /en/about render the home page byte for byte (compared with cmp on the
 // served HTML: 11831 characters, identical). Until the company copy exists they are a duplicate of the
 // home page indexed as an "about" page, so they ask not to be indexed. Remove this when the copy lands.
 return{metadataBase:new URL(origin),title,description,robots:{index:false,follow:true},alternates:{canonical:origin+path,languages:{ar:origin+'/about',en:origin+'/en/about','x-default':origin+'/about'}},openGraph:{type:'website',siteName:'GymEG',title:shareTitle,description,url:origin+path,locale:en?'en_US':'ar_EG',alternateLocale:[en?'ar_EG':'en_US'],images:[{url:origin+shareImage,width:1200,height:630,alt:shareTitle}]},twitter:{card:'summary_large_image',title:shareTitle,description,images:[origin+shareImage]}};
}

export function publicMetadata(en=false,trial=false):Metadata{
 const origin=siteOrigin(),path=trial?'/demo':en?'/en':'/';
 const title=trial?'GymEG — تجربة مجانية 14 يومًا':en?'Gym Management Software for Gyms in Egypt | GymEG':'برنامج إدارة الجيم في مصر | اشتراكات وحضور وتحصيل | GymEG';
 const description=trial?'أنشئ حساب مالك، أكّد بريدك، وابدأ تجربة 14 يومًا على ناديك ببياناتك. لا تحتاج كود دعوة، والدفع بعد التجربة بتحويل InstaPay أو المحفظة.':en?'Gym management software for gyms in Egypt: members, memberships, attendance, collections and branches on Windows, web and Android. 14-day free trial.':'برنامج إدارة الجيمات وصالات الجيم: الأعضاء والاشتراكات والحضور والتحصيل والفروع على Windows والويب و Android. تجربة 14 يومًا ثم باقات بالجنيه.';
 const shareTitle=trial?title:en?'GymEG — YOUR GYM. ONE SYSTEM.':'GymEG | قوة الإدارة في إيدك';
 return{metadataBase:new URL(origin),title,description,robots:{index:indexingAllowed(),follow:true},alternates:{canonical:origin+path,...(!trial?{languages:{ar:origin+'/',en:origin+'/en','x-default':origin+'/'}}:{})},openGraph:{type:'website',siteName:'GymEG',title:shareTitle,description,url:origin+path,locale:en?'en_US':'ar_EG',alternateLocale:[en?'ar_EG':'en_US'],images:[{url:origin+shareImage,width:1200,height:630,alt:en?'GymEG — YOUR GYM. ONE SYSTEM.':'GymEG — قوة الإدارة في إيدك'}]},twitter:{card:'summary_large_image',title:shareTitle,description,images:[origin+shareImage]}};
}

export function pricingMetadata(en=false):Metadata{
 const origin=siteOrigin(),path=en?'/en/pricing':'/pricing';
 const title=en?'GymEG pricing | Three plans in EGP, 14-day free trial':'أسعار GymEG | ثلاث باقات بالجنيه المصري وتجربة 14 يومًا';
const description=en?`GymEG plans in EGP: Basic ${planPriceText.basic.m}, Standard ${planPriceText.standard.m} and Pro ${planPriceText.pro.m} per month, SMS in every plan, and a 14-day free trial before you pay.`:`أسعار GymEG بالجنيه المصري: Basic بـ${planPriceText.basic.m} و Standard بـ${planPriceText.standard.m} و Pro بـ${planPriceText.pro.m} شهريًا، مع SMS في كل باقة، وتجربة 14 يومًا قبل ما تدفع.`;
 const shareTitle=en?'GymEG — clear pricing, no surprises':'GymEG — أسعار واضحة من الأول';
 return{metadataBase:new URL(origin),title,description,robots:{index:indexingAllowed(),follow:true},alternates:{canonical:origin+path,languages:{ar:origin+'/pricing',en:origin+'/en/pricing','x-default':origin+'/pricing'}},openGraph:{type:'website',siteName:'GymEG',title:shareTitle,description,url:origin+path,locale:en?'en_US':'ar_EG',alternateLocale:[en?'ar_EG':'en_US'],images:[{url:origin+shareImage,width:1200,height:630,alt:shareTitle}]},twitter:{card:'summary_large_image',title:shareTitle,description,images:[origin+shareImage]}};
}
// The downloads pages exist in both languages, each canonical on its own route with the other as its
// alternate. Until 23 December the English page still pointed its Arabic alternate at the home page's
// #downloads anchor while /downloads pointed at itself, so the pair disagreed; both now name each other.
// Neither builder carried an openGraph or twitter card, so the page a gym owner is sent (the download
// page) had no preview card at all.
export function downloadsMetadata():Metadata{
 const origin=siteOrigin(),path='/en/downloads';
 const title='Download the GymEG apps | Windows, Android and iPhone';
 const description='Download GymEG for club management on Windows and Android, and the members app for Android or iPhone. Same club, same account, same data.';
 const shareTitle='GymEG — download the apps';
 return{metadataBase:new URL(origin),title,description,robots:{index:indexingAllowed(),follow:true},alternates:{canonical:origin+path,languages:{ar:origin+'/downloads',en:origin+path,'x-default':origin+'/downloads'}},openGraph:{type:'website',siteName:'GymEG',title:shareTitle,description,url:origin+path,locale:'en_US',alternateLocale:['ar_EG'],images:[{url:origin+shareImage,width:1200,height:630,alt:shareTitle}]},twitter:{card:'summary_large_image',title:shareTitle,description,images:[origin+shareImage]}};
}
export function arDownloadsMetadata():Metadata{
 const origin=siteOrigin(),path='/downloads';
 const title='تحميل تطبيقات GymEG | Windows وأندرويد وآيفون';
 const description='حمّل GymEG لإدارة النادي على Windows وأندرويد، وتطبيق الأعضاء على أندرويد وآيفون. نفس النادي، ونفس الحساب، ونفس البيانات.';
 const shareTitle='GymEG — حمّل التطبيقات';
 return{metadataBase:new URL(origin),title,description,robots:{index:indexingAllowed(),follow:true},alternates:{canonical:origin+path,languages:{ar:origin+path,en:origin+'/en/downloads','x-default':origin+path}},openGraph:{type:'website',siteName:'GymEG',title:shareTitle,description,url:origin+path,locale:'ar_EG',alternateLocale:['en_US'],images:[{url:origin+shareImage,width:1200,height:630,alt:shareTitle}]},twitter:{card:'summary_large_image',title:shareTitle,description,images:[origin+shareImage]}};
}
export function featureMetadata(en=false):Metadata{
 const origin=siteOrigin(),path=en?'/en/features':'/features';
 const title=en?'GymEG features in detail | Everything the gym system does':'كل مميزات GymEG بالتفصيل | كل ما يفعله نظام إدارة الجيم';
 const description=en?'Every GymEG feature: memberships, attendance, collections, stock, training, WhatsApp, reports and the apps, grouped for owners, staff and members.':'كل مميزات GymEG: الاشتراكات والحضور والتحصيل والمخزون والتدريب وواتساب والتقارير والتطبيقات، مقسمة للمالك والفريق والعضو.';
 const shareTitle=en?'GymEG — every feature, in detail':'GymEG — كل المميزات بالتفصيل';
 return{metadataBase:new URL(origin),title,description,robots:{index:indexingAllowed(),follow:true},alternates:{canonical:origin+path,languages:{ar:origin+'/features',en:origin+'/en/features','x-default':origin+'/features'}},openGraph:{type:'website',siteName:'GymEG',title:shareTitle,description,url:origin+path,locale:en?'en_US':'ar_EG',alternateLocale:[en?'ar_EG':'en_US'],images:[{url:origin+shareImage,width:1200,height:630,alt:shareTitle}]},twitter:{card:'summary_large_image',title:shareTitle,description,images:[origin+shareImage]}};
}
// The Arabic and English legal texts live on one route each and are switched by ?lang=en.
// Each language gets its own absolute canonical and a hreflang pair so neither is treated as a
// duplicate of the other.
export function legalMetadata(kind:'terms'|'privacy',en=false):Metadata{
 const origin=siteOrigin(),path='/'+kind,enPath='/en/'+kind,canonical=origin+(en?enPath:path);
 const terms=kind==='terms';
 const title=terms?(en?'GymEG — Terms of Service':'GymEG — شروط الخدمة'):(en?'GymEG — Privacy Policy':'GymEG — سياسة الخصوصية');
 const description=terms?(en?'GymEG terms of service: subscription, trial, activation, support and what the club is responsible for.':'شروط استخدام GymEG: الاشتراك والتجربة والتفعيل والدعم ومسؤوليات النادي.'):(en?'GymEG privacy policy: what data is collected, how it is protected and when it is deleted.':'سياسة خصوصية GymEG: ما البيانات التي نجمعها وكيف نحميها ومتى نحذفها.');
 return{metadataBase:new URL(origin),title,description,robots:{index:true,follow:true},alternates:{canonical,languages:{ar:origin+path,en:origin+enPath,'x-default':origin+path}},openGraph:{type:'website',siteName:'GymEG',title,description,url:canonical,locale:en?'en_US':'ar_EG',alternateLocale:[en?'ar_EG':'en_US'],images:[{url:origin+shareImage,width:1200,height:630,alt:title}]},twitter:{card:'summary_large_image',title,description,images:[origin+shareImage]}};
}
export function demoMetadata(en=false):Metadata{
 const origin=siteOrigin(),canonical=origin+'/demo'+(en?'?lang=en':'');
 const title=en?`Start a ${TRIAL_DAYS}-day GymEG trial | Gym management software`:`ابدأ تجربة GymEG ${TRIAL_DAYS} يومًا | برنامج إدارة الجيم`;
 const description=en?`Create an owner account, confirm your email and run the full system on your own club for ${TRIAL_DAYS} days. No invite code; you pay only after the trial.`:`أنشئ حساب مالك، أكّد بريدك، وجرّب النظام كاملًا على ناديك ${TRIAL_DAYS} يومًا. بدون كود دعوة، والدفع بعد التجربة فقط.`;
 return{metadataBase:new URL(origin),title,description,robots:{index:indexingAllowed(),follow:true},alternates:{canonical,languages:{ar:origin+'/demo',en:origin+'/demo?lang=en','x-default':origin+'/demo'}},openGraph:{type:'website',siteName:'GymEG',title,description,url:canonical,locale:en?'en_US':'ar_EG',alternateLocale:[en?'ar_EG':'en_US'],images:[{url:origin+shareImage,width:1200,height:630,alt:title}]},twitter:{card:'summary_large_image',title,description,images:[origin+shareImage]}};
}
