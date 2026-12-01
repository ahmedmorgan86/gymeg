import Link from 'next/link';
import {findGuide,guideSlugs} from '../lib/guides';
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
  <p style={{marginTop:32}}><a href={pdf} target="_blank" rel="noopener noreferrer">{t('نسخة PDF','PDF copy')}</a></p>
  <footer style={{display:'flex',gap:16,flexWrap:'wrap',marginTop:16}}><Link href={'/terms'+(en?'?lang=en':'')}>{t('شروط الخدمة','Terms of Service')}</Link><Link href={'/privacy'+(en?'?lang=en':'')}>{t('سياسة الخصوصية','Privacy Policy')}</Link></footer>
 </main>;
}
