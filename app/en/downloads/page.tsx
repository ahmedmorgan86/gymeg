import type {Metadata} from 'next';
import DownloadsSection from '../../downloads-section';
import {DownloadsAfter, DownloadsSync} from '../../downloads-chrome';
import {downloadsMetadata} from '../../lib/seo';
import styles from '../../public-site.module.css';
import PublicHeader from '../../public-header';
import {PublicFooter} from '../../public-chrome';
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
  <PublicHeader en/>
  <DownloadsSync en/>
  <DownloadsSection en supportCard={supportCard} detailed/>
  <DownloadsAfter en/>
  <PublicFooter en/>
 </main>;
}
