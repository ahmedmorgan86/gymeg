import Link from 'next/link';
import {findGuide,guideSlugs} from '../lib/guides';
import {WHATSAPP_NUMBER} from '../whatsapp-contact';
import PublicMeasurement from '../public-measurement';
export default function GuideView({slug,en}:{slug:string;en:boolean}){
 const g=findGuide(slug);
 if(!g)return null;
 const t=(a:string,e:string)=>en?e:a;
 const pdf='/manuals/'+guideSlugs[slug];
 return <main dir={en?'ltr':'rtl'} style={{maxWidth:820,margin:'0 auto',padding:'20px 16px 60px',lineHeight:1.8,fontFamily:'inherit'}}><PublicMeasurement/>
  <header style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',marginBottom:18}}><Link prefetch={false} href="/">GymEG</Link><a href={'?lang='+(en?'ar':'en')}>{en?'العربية':'English'}</a></header>
  <h1>{en?g.en:g.ar}</h1><p>{t(g.audience,'Operating guide in Arabic and English.')}</p>
  <nav aria-label={t('المحتويات','Contents')}><ol>{g.topics.map((x,i)=><li key={i}><a href={'#t'+i}>{en?x[1]:x[0]}</a></li>)}</ol></nav>
  {g.topics.map((x,i)=><section key={i} id={'t'+i} style={{marginTop:28}}><h2>{i+1}. {en?x[1]:x[0]}</h2>{x[2].map((p,j)=><p key={j}>{en?p[1]:p[0]}</p>)}</section>)}
  <section style={{marginTop:36,padding:'20px 18px',border:'1px solid var(--line,#e4e4e7)',borderRadius:18}}>
   <h2 style={{margin:'0 0 8px',fontSize:22}}>{t('جرّب اللي قريته على ناديك','Try what you just read on your own club')}</h2>
   <p style={{margin:'0 0 14px'}}>{t('14 يوم كاملة بلا كارت، وتقدر تصدّر بياناتك في أي وقت.','14 days, no card. Export your data any time.')}</p>
   <Link prefetch={false} className="button primary" href={en?'/sign-in?register=1&lang=en':'/sign-in?register=1'} style={{display:'inline-block',padding:'12px 18px',borderRadius:12,background:'#8b50e8',color:'#fff',fontWeight:700,textDecoration:'none'}}>{t('ابدأ تجربة 14 يومًا','Start the 14-day trial')}</Link>
  </section>
  <p style={{marginTop:20,fontSize:14}}>{t('عندك سؤال قبل ما تسجل؟ كلّم الدعم على واتساب','Questions before you sign up? Talk to support on WhatsApp')} <a href={'https://wa.me/'+WHATSAPP_NUMBER} target="_blank" rel="noopener noreferrer" aria-label={t('كلّم الدعم على واتساب','Talk to support on WhatsApp')} style={{display:'inline-flex',alignItems:'center',verticalAlign:'middle'}}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor" focusable="false"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.38A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 1 1 6.97 3.85Zm4.5-6.1c-.25-.12-1.46-.72-1.69-.8-.23-.09-.39-.12-.56.12-.16.25-.64.8-.78.97-.14.16-.29.18-.54.06a6.7 6.7 0 0 1-1.97-1.22 7.4 7.4 0 0 1-1.36-1.69c-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.41-.56-.42h-.47c-.16 0-.43.06-.65.31-.23.25-.86.84-.86 2.06s.88 2.39 1 2.55c.12.17 1.74 2.65 4.2 3.72.59.25 1.05.4 1.4.52.59.19 1.12.16 1.55.1.47-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.14-1.17-.06-.1-.23-.16-.48-.29Z"/></svg></a></p>
  <p style={{marginTop:32}}><a href={pdf} target="_blank" rel="noopener noreferrer">{t('نسخة PDF','PDF copy')}</a></p>
  <footer style={{display:'flex',gap:16,flexWrap:'wrap',marginTop:16}}><Link prefetch={false} href={(en?'/en/terms':'/terms')}>{t('شروط الخدمة','Terms of Service')}</Link><Link prefetch={false} href={(en?'/en/privacy':'/privacy')}>{t('سياسة الخصوصية','Privacy Policy')}</Link></footer>
 </main>;
}
