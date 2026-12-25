import {readSpace} from '../../lib/server-workspace';
import {verifyConsentLink} from '../../lib/consent-link';
import {firstNameOf} from '../../lib/member-name';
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
  // A token whose nonce has moved on is either the link the member just answered with, or one the
  // club has since revoked or replaced. Only the first shows the confirmation - that reader is the
  // person who tapped a moment ago and expects to see their answer. Everything else is dead: an old
  // link sitting in a WhatsApp thread must not show a member's name and answer to whoever finds it.
  const spent = member.consentNonce !== payload.nonce;
  const answeredHere = spent && member.consentAnsweredNonce === payload.nonce;
  // The confirmation belongs to the member's own answer, not to the link. When the club recorded the
  // answer, the member never gave it: the link they are holding goes back to the question, says who
  // recorded what, and keeps both choices. Otherwise a member whose club recorded a no is shut out
  // of the club's messages by a decision that was never theirs, holding a link that cannot undo it
  // (25 December 2026).
  const memberOwnsAnswer = member.whatsapp?.actor === 'member';
  const confirmHere = answeredHere && memberOwnsAnswer;
  if (spent && !answeredHere) return <Dead />;

  const club = state.settings?.name?.trim() || 'GymEG';
  const firstName = firstNameOf(member.name);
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
      byMember={memberOwnsAnswer}
      spent={confirmHere}
    />
  );
}

function Dead() {
  return (
    <main className={styles.page} dir="rtl" lang="ar">
      <section className={styles.card}>
        <h1>GymEG</h1>
        <p className={styles.lead}>هذا الرابط غير صالح. اطلب من النادي رابطًا جديدًا.</p>
        <p className={styles.small} dir="ltr" lang="en">This link is not valid. Ask the club for a new one.</p>
      </section>
    </main>
  );
}
