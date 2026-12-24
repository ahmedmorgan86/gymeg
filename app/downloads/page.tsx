import type {Metadata} from 'next';
import Link from 'next/link';
import DownloadsSection from '../downloads-section';
import {DownloadsAfter, DownloadsSync} from '../downloads-chrome';
import {arDownloadsMetadata} from '../lib/seo';
import PublicHeader from '../public-header';
import {PublicFooter} from '../public-chrome';
import styles from '../public-site.module.css';
import {authState} from '../chatgpt-auth';
import {commercialTransaction} from '../lib/commercial';
import ContactBand from '../contact-band';

// The Arabic downloads page. The three app cards already existed as the home page's
// #downloads block, and /en/downloads had its own page; an Arabic visitor following a
// link to /downloads landed on a 404. This page is the design's downloads page: its title
// and subtitle, the same three app cards, and the closing band with the trial and demo.
// The support card is for the platform owner alone (29 November and 10 December: the support app
// is his, not a customer app), so this page has to know who is asking and cannot be prerendered.
// It uses the same check /support-install uses: a signed-in account that is in gymos.platform_admins.
// Anything that stops that check from answering (no session, database down) answers "not the owner",
// so a visitor never sees the card and a broken database never breaks the page.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = arDownloadsMetadata();

async function platformOwnerViewing() {
  const {user, outage} = await authState();
  if (outage || !user) return false;
  try {
    return await commercialTransaction(user, async (_client, platform) => platform);
  } catch {
    return false;
  }
}

export default async function Downloads() {
  const supportCard = await platformOwnerViewing();
  return (
    <div dir="rtl" lang="ar">
     <PublicHeader en={false}/>
      <main>
        {/* The downloads block draws its own heading, so this page does not repeat it: the
            first render of this page showed the same title twice with an empty band between
            them (20 December, 390 and 1280). The page adds only the trial band at the end. */}
        <DownloadsSync en={false}/>
        <DownloadsSection en={false} titleAs="h1" supportCard={supportCard} detailed />
        <DownloadsAfter en={false}/>
        <section className={styles.section}>
          <div className={styles.ctaBand}>
            <div>
              <h2>ابدأ تشغيل ناديك مع GymEG.</h2>
              <p>جرّب النظام 14 يومًا بدون بطاقة. اختر الباقة بعد التجربة.</p>
            </div>
            <div className={styles.actions}>
              <Link prefetch={false} className={styles.primary} href="/sign-in?register=1">ابدأ التجربة المجانية</Link>
              <Link prefetch={false} className={styles.secondary} href="/demo">شاهد النظام</Link>
            </div>
          </div>
        </section>
        <ContactBand ar="صفحة التواصل" en="Contact page" english={false} question="مش جاهز تعمل حساب؟" />
      </main>
     <PublicFooter en={false}/>
    </div>
  );
}
