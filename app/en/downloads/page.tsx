import type {Metadata} from 'next';
import Image from 'next/image';
import Link from 'next/link';
import DownloadsSection from '../../downloads-section';
import {downloadsMetadata} from '../../lib/seo';
import styles from '../../public-site.module.css';
import PublicMobileNav from '../../public-mobile-nav';
import {authState} from '../../chatgpt-auth';
import {commercialTransaction} from '../../lib/commercial';

// The English site used to send people to the Arabic home page's downloads anchor. This is the
// English page itself: same three app cards, same links, its own URL.
// The support card is for the platform owner alone, so this page asks who is viewing it and is
// not prerendered. Same check as /support-install; any failure answers "not the owner".
export const dynamic = 'force-dynamic';
export const metadata: Metadata = downloadsMetadata();

async function platformOwnerViewing() {
 const {user, outage} = await authState();
 if (outage || !user) return false;
 try {
  return await commercialTransaction(user, async (_client, platform) => platform);
 } catch {
  return false;
 }
}

export default async function EnglishDownloads(){
 const supportCard = await platformOwnerViewing();
 return <main className={styles.site} lang="en" dir="ltr">
  <header className={styles.header}>
   <Link href="/en" className={styles.brand}><Image src="/icons/brand-main.svg?v=20261029-gymeg-r2" width={42} height={42} alt="GymEG logo"/><span>GymEG<small>GYM MANAGEMENT</small></span></Link>
   <nav aria-label="Main navigation"><Link href="/en/features">Features</Link><Link href="/en/pricing">Pricing</Link><Link href="/en/downloads" aria-current="page">Downloads</Link><Link href="/sign-in?lang=en">Sign in</Link><Link href="/clubs?lang=en">My clubs</Link></nav>
   <PublicMobileNav label="Menu" items={[{href: '/en/features', label: 'Features'}, {href: '/en/pricing', label: 'Pricing'}, {href: '/en/downloads', label: 'Downloads', current: true}, {href: '/sign-in?lang=en', label: 'Sign in'}, {href: '/clubs?lang=en', label: 'My clubs'}]}/>
   <div className={styles.headerTools}><Link href="/#downloads" hrefLang="ar">عربي</Link></div>
  </header>
  <DownloadsSection en titleAs="h1" supportCard={supportCard}/>
  <footer className={styles.footer}>
   <Link className={styles.brand} href="/en"><Image src="/icons/brand-main.svg?v=20261029-gymeg-r2" width={36} height={36} alt="GymEG logo"/>GymEG</Link>
   <p>Gym and fitness club management software</p>
   <div><Link href="/member">Member sign-in</Link><Link href="/en/terms">Terms of Service</Link><Link href="/en/privacy">Privacy Policy</Link><span>© {new Date().getUTCFullYear()} GymEG<span className={styles.rights}>All rights reserved.</span></span></div>
  </footer>
 </main>;
}
