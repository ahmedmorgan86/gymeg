'use client';
import {useState} from 'react';
import {consentText} from '../../lib/whatsapp-consent-text';
import ConsentButtons from './consent-buttons';
import styles from './consent.module.css';

/**
 * The card a member sees, apart from the token that decides who they are.
 *
 * It is split out of the page so the browser suite can render the real thing with a synthetic
 * member - the three states, both languages, both themes, at 390 and 1280 - without a database,
 * a session or a link that has to be minted first. The page keeps the token work; this keeps the
 * words and the two choices.
 */

/**
 * An answered link is the club's name and this sentence, nothing else. The question and the line
 * about the link expiring belong to the state that can still take an answer: leaving them above a
 * thank-you invites a press the link can no longer honour (Ahmed, 23 December 2026). Both answers
 * end here, so the sentence is written once.
 */
export function ConsentConfirmation({lang, yes}: {lang: 'ar' | 'en'; yes: boolean}) {
  const t = (ar: string, en: string) => (lang === 'en' ? en : ar);
  return (
    <p role="status" className={styles.done}>
      {yes
        ? t('شكرًا، سجّلنا موافقتك وستصلك رسائل النادي.', 'Thank you, your yes is recorded and the club can message you.')
        : t('شكرًا، سجّلنا أنك لا ترغب في الرسائل، ولن تصلك.', 'Thank you, your no is recorded and you will not be messaged.')}
    </p>
  );
}

export default function ConsentCard({
  token,
  club,
  firstName,
  lang,
  current,
  answeredAt,
  byMember,
  spent = false,
}: {
  token: string;
  club: string;
  firstName: string;
  lang: 'ar' | 'en';
  current: string;
  answeredAt: string;
  byMember: boolean;
  spent?: boolean;
}) {
  // One flag for both ways into the answered state: the member's press on this page, and the reload
  // of a link that has already been answered. A used link with no answer behind it never reaches
  // this card - the page sends it to the dead-link screen.
  const [answer, setAnswer] = useState<'unanswered' | 'yes' | 'no'>(
    spent ? (current === 'yes' ? 'yes' : 'no') : 'unanswered',
  );
  return (
    <main className={styles.page} dir={lang === 'en' ? 'ltr' : 'rtl'} lang={lang}>
      <section className={styles.card}>
        <h1>{club}</h1>
        {answer === 'unanswered' ? (
          <>
            <p className={styles.lead}>{consentText(lang, firstName, club)}</p>
            <p className={styles.small}>
              {lang === 'en'
                ? 'This link is for the member it reached, and it keeps working: open it any time to see the answer you recorded.'
                : 'هذا الرابط مخصّص للعضو الذي استلمه فقط، ويبقى صالحًا: افتحه في أي وقت وسترى إجابتك المسجّلة.'}
            </p>
            <ConsentButtons
              token={token}
              current={current}
              answeredAt={answeredAt}
              byMember={byMember}
              lang={lang}
              onAnswered={(enabled) => setAnswer(enabled ? 'yes' : 'no')}
            />
          </>
        ) : (
          <ConsentConfirmation lang={lang} yes={answer === 'yes'} />
        )}
      </section>
    </main>
  );
}
