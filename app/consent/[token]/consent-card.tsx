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
  return (
    <main className={styles.page} dir={lang === 'en' ? 'ltr' : 'rtl'} lang={lang}>
      <section className={styles.card}>
        <h1>{club}</h1>
        <p className={styles.lead}>{consentText(lang, firstName, club)}</p>
        <p className={styles.small}>
          {lang === 'en'
            ? 'The link stops working once you use it. If you want to change your answer later, ask the club for a new link.'
            : 'اللينك ده بيبطّل بعد ما تستخدمه. لو حبيت تغيّر إجابتك بعدين، اطلب من النادي لينك جديد.'}
        </p>
        <ConsentButtons token={token} current={current} answeredAt={answeredAt} byMember={byMember} lang={lang} spent={spent} />
      </section>
    </main>
  );
}
