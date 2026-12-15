import Link from 'next/link';
import {findGuide,guideSlugs} from '../lib/guides';
import {WHATSAPP_NUMBER} from '../whatsapp-contact';
export default function GuideView({slug,en}:{slug:string;en:boolean}){
 const g=findGuide(slug);
 if(!g)return null;
 const t=(a:string,e:string)=>en?e:a;
 const pdf='/manuals/'+guideSlugs[slug];
 return <main dir={en?'ltr':'rtl'} style={{maxWidth:820,margin:'0 auto',padding:'20px 16px 60px',lineHeight:1.8,fontFamily:'inherit'}}>
  <header style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',marginBottom:18}}><Link href="/">GymEG</Link><a href={'?lang='+(en?'ar':'en')}>{en?'العربية':'English'}</a></header>
  <h1>{en?g.en:g.ar}</h1><p>{t(g.audience,'Operating guide in Arabic and English.')}</p>
  <nav aria-label={t('المحتويات','Contents')}><ol>{g.topics.map((x,i)=><li key={i}><a href={'#t'+i}>{en?x[1]:x[0]}</a></li>)}</ol></nav>
  {g.topics.map((x,i)=><section key={i} id={'t'+i} style={{marginTop:28}}><h2>{i+1}. {en?x[1]:x[0]}</h2>{x[2].map((p,j)=><p key={j}>{en?p[1]:p[0]}</p>)}</section>)}
  <section style={{marginTop:36,padding:'20px 18px',border:'1px solid var(--line,#e4e4e7)',borderRadius:18}}>
   <h2 style={{margin:'0 0 8px',fontSize:22}}>{t('جرّب اللي قريته على ناديك','Try what you just read on your own club')}</h2>
   <p style={{margin:'0 0 14px'}}>{t('30 يوم كاملة بلا كارت، وتقدر تصدّر بياناتك في أي وقت.','30 days, no card. Export your data any time.')}</p>
   <Link className="button primary" href={en?'/sign-in?register=1&lang=en':'/sign-in?register=1'} style={{display:'inline-block',padding:'12px 18px',borderRadius:12,background:'#8b50e8',color:'#fff',fontWeight:700,textDecoration:'none'}}>{t('ابدأ تجربة 30 يومًا','Start the 30-day trial')}</Link>
  </section>
  <p style={{marginTop:20,fontSize:14}}>{t('عندك سؤال قبل ما تسجل؟ كلّم صاحب المنصة على واتساب','Questions before you sign up? Message the founder on WhatsApp')} <a href={'https://wa.me/'+WHATSAPP_NUMBER} target="_blank" rel="noopener noreferrer">{t('واتساب','WhatsApp')}</a></p>
  <p style={{marginTop:32}}><a href={pdf} target="_blank" rel="noopener noreferrer">{t('نسخة PDF','PDF copy')}</a></p>
  <footer style={{display:'flex',gap:16,flexWrap:'wrap',marginTop:16}}><Link href={(en?'/en/terms':'/terms')}>{t('شروط الخدمة','Terms of Service')}</Link><Link href={(en?'/en/privacy':'/privacy')}>{t('سياسة الخصوصية','Privacy Policy')}</Link></footer>
 </main>;
}
