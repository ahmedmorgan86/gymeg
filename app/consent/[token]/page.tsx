import {notFound} from 'next/navigation';
import {readSpace} from '../../lib/server-workspace';
import {verifyConsentLink} from '../../lib/consent-link';
import ConsentButtons from './consent-buttons';
import styles from './consent.module.css';

export const dynamic = 'force-dynamic';

/**
 * The page a member reaches from the link or QR at reception: no session, no PIN, one tap.
 *
 * Everything shown here comes from the signed token, never from the query string: the club
 * name is read from the club the token names. A token that does not verify, names a member
 * that is gone or archived, or carries a nonce the club has since changed gets the same
 * plain "this link is not valid any more" page and nothing about the member.
 */
export default async function ConsentPage({params}: {params: Promise<{token: string}>}) {
  const {token} = await params;
  const payload = verifyConsentLink(decodeURIComponent(token));
  if (!payload) return <Dead />;
  const {state} = await readSpace(payload.owner);
  const member = state.members.find((m) => m.id === payload.member && m.branch === payload.branch && !m.demo && !m.archived);
  if (!member || member.consentNonce !== payload.nonce) return <Dead />;

  const club = state.settings?.name?.trim() || 'GymEG';
  const firstName = member.name.trim().split(/\s+/)[0];
  const current = member.whatsapp?.enabled === true ? 'yes' : member.whatsapp?.enabled === false ? 'no' : 'never';

  return (
    <main className={styles.page} dir={member.waLang === 'en' ? 'ltr' : 'rtl'} lang={member.waLang === 'en' ? 'en' : 'ar'}>
      <section className={styles.card}>
        <h1>{club}</h1>
        <p className={styles.lead}>
          {member.waLang === 'en'
            ? `${firstName}, do you want to receive WhatsApp messages from ${club} about your membership, renewals and visits?`
            : `${firstName}، تحب تستقبل رسائل واتساب من ${club} عن اشتراكك والتجديد والحضور؟`}
        </p>
        <p className={styles.small}>
          {member.waLang === 'en'
            ? 'You can change this answer at any time, and this link stops working once it is used or the club replaces it.'
            : 'تقدر تغيّر إجابتك في أي وقت، واللينك ده بيبطّل بعد ما تستخدمه أو النادي يغيّره.'}
        </p>
        <ConsentButtons token={token} current={current} lang={member.waLang === 'en' ? 'en' : 'ar'} />
      </section>
    </main>
  );
}

function Dead() {
  return (
    <main className={styles.page} dir="rtl" lang="ar">
      <section className={styles.card}>
        <h1>GymEG</h1>
        <p className={styles.lead}>اللينك ده مش صالح. اطلب من النادي لينك جديد.</p>
        <p className={styles.small} dir="ltr" lang="en">This link is not valid. Ask the club for a new one.</p>
      </section>
    </main>
  );
}
