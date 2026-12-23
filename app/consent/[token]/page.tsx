import {readSpace} from '../../lib/server-workspace';
import {verifyConsentLink} from '../../lib/consent-link';
import ConsentCard from './consent-card';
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
  if (!member) return <Dead />;
  // A token whose nonce has moved on has been used. If the member answered, the page shows the
  // confirmation rather than the dead-link page - the person reading it is the person who used it -
  // and with no answer behind it, a stale token is as dead as any other.
  const spent = member.consentNonce !== payload.nonce;
  if (spent && !member.whatsapp?.at) return <Dead />;

  const club = state.settings?.name?.trim() || 'GymEG';
  const firstName = member.name.trim().split(/\s+/)[0];
  // What is on record, and who put it there. A link that can still take an answer shows both to the
  // member and offers the two choices, so a no - the member's own or one the club recorded - can
  // still become a yes from a fresh link. A link that has been answered shows the confirmation
  // alone: the question belongs to the state that can still change (23 December 2026).
  // "never" stays "never" until the member answers.
  const current = member.whatsapp?.enabled === true ? 'yes' : member.whatsapp?.enabled === false ? 'no' : 'never';

  return (
    <ConsentCard
      token={token}
      club={club}
      firstName={firstName}
      lang={member.waLang === 'en' ? 'en' : 'ar'}
      current={current}
      answeredAt={member.whatsapp?.at ?? ''}
      byMember={member.whatsapp?.actor === 'member'}
      spent={spent}
    />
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
