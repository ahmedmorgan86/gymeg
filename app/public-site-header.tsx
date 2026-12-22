"use client";
import Image from 'next/image';
import Link from 'next/link';
import {Moon,Sun} from 'lucide-react';
import styles from './public-site.module.css';
import PublicMobileNav from './public-mobile-nav';

// The one header for the public product pages. Features and Pricing each rolled their own copy
// and they drifted apart (different logo size, tools, mobile-menu position and two different
// stylesheets), so a visitor moving between them saw two different sites (Ahmed, 2026-12-22).
// Both render this, with only the current page marked differently.
function openAssistant(){const w=window as unknown as {gymegAssistantOpen?:()=>void};if(typeof w.gymegAssistantOpen==='function')w.gymegAssistantOpen();}

export default function PublicSiteHeader({en,current,theme,onToggleTheme}:{en:boolean;current:'features'|'pricing';theme:string;onToggleTheme:()=>void}){
 const t=(ar:string,english:string)=>en?english:ar;
 const links=[
  {href:en?'/en/features':'/features',label:t('المميزات','Features'),page:'features'},
  {href:en?'/en/pricing':'/pricing',label:t('الباقات','Pricing'),page:'pricing'},
  {href:en?'/en/downloads':'/#downloads',label:t('التحميل','Downloads')},
  {href:en?'/en/about#activation':'/#activation',label:t('الشراء والدعم','Purchase & support')},
  {href:en?'/sign-in?lang=en':'/sign-in',label:t('تسجيل الدخول','Sign in')},
  {href:en?'/clubs?lang=en':'/clubs',label:t('أنديتي','My clubs')},
 ];
 const otherHref=en?`/${current}`:`/en/${current}`;
 return <header className={styles.header}>
  <Link href={en?'/en/about':'/'} className={styles.brand}><Image src="/icons/brand-main.svg?v=20261029-gymeg-r2" width={42} height={42} alt={en?"GymEG logo":"شعار GymEG"}/><span>GymEG<small>{t('نظام إدارة الجيم','GYM MANAGEMENT')}</small></span></Link>
  <nav aria-label={t('القائمة الرئيسية','Main navigation')}>{links.map(link=><Link key={link.href} href={link.href} aria-current={link.page===current?'page':undefined}>{link.label}</Link>)}</nav>
  <PublicMobileNav label={t('القائمة','Menu')} items={links.map(link=>({href:link.href,label:link.label,current:link.page===current}))}/>
  <div className={styles.headerTools}><button type="button" className={styles.assistantTool} data-testid="assistant-tool" onClick={()=>openAssistant()} aria-label={t('اسأل مساعد GymEG','Ask the GymEG assistant')}>✦</button>
   <button type="button" onClick={onToggleTheme} aria-label={theme==='dark'?t('الوضع النهاري','Light mode'):t('الوضع الليلي','Dark mode')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
   <Link href={otherHref} hrefLang={en?'ar':'en'}>{en?'عربي':'EN'}</Link>
  </div>
 </header>;
}
