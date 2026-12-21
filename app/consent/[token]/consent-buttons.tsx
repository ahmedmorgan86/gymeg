'use client';
import {useState} from 'react';
import styles from './consent.module.css';

/**
 * The two choices, always.
 *
 * The page used to open on the member's current answer: a yes or a no showed the "recorded"
 * line and no buttons at all. A member who said no once - or whose answer the club recorded
 * for them - could therefore never say yes again from a link; the only way back was a staff
 * switch, which is the club's word, not the member's. Now the page says what is on record and
 * who recorded it, and both buttons stay on the screen so a fresh link can change the answer
 * in either direction. The server still writes the answer, the time and the actor.
 */
export default function ConsentButtons({
  token,
  current,
  answeredAt,
  byMember,
  lang,
}: {
  token: string;
  current: string;
  answeredAt: string;
  byMember: boolean;
  lang: 'ar' | 'en';
}) {
  const t = (ar: string, en: string) => (lang === 'en' ? en : ar);
  const [state, setState] = useState<'idle' | 'busy' | 'done-yes' | 'done-no' | 'failed'>('idle');

  async function answer(enabled: boolean) {
    setState('busy');
    try {
      const r = await fetch('/api/consent-link', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({token, enabled}),
      });
      const data = await r.json().catch(() => ({}));
      setState(r.ok && data?.ok ? (enabled ? 'done-yes' : 'done-no') : 'failed');
    } catch {
      setState('failed');
    }
  }

  if (state === 'done-yes' || state === 'done-no') {
    return (
      <p role="status" className={styles.done}>
        {state === 'done-yes'
          ? t('شكرًا، سجّلنا موافقتك وهتوصلك رسائل النادي.', 'Thank you, your yes is recorded and the club can message you.')
          : t('شكرًا، سجّلنا إنك مش عايز رسائل، ومش هتوصلك.', 'Thank you, your no is recorded and you will not be messaged.')}
      </p>
    );
  }

  // The date is the answer's own date, not today's: a member reading "you said no" needs to
  // know which day that was, and the record carries it.
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(answeredAt ?? '');
  const when = day ? `${day[3]}/${day[2]}/${day[1]}` : '';
  const recorded =
    current === 'yes'
      ? t('موافق', 'yes')
      : current === 'no'
        ? t('مش موافق', 'no')
        : '';

  return (
    <>
      {recorded ? (
        <p role="status" className={styles.small}>
          {byMember
            ? t(
                `إجابتك المسجّلة: ${recorded}${when ? ` يوم ${when}` : ''}. تقدر تغيّرها من تحت.`,
                `Your recorded answer: ${recorded}${when ? ` on ${when}` : ''}. You can change it below.`,
              )
            : t(
                `النادي سجّل إجابة: ${recorded}${when ? ` يوم ${when}` : ''}، مش إجابتك انت. إجابتك انت تحت.`,
                `The club recorded an answer: ${recorded}${when ? ` on ${when}` : ''}, not your own. Your own answer is below.`,
              )}
        </p>
      ) : null}
      <div className={styles.actions}>
        <button className={styles.yes} disabled={state === 'busy'} onClick={() => void answer(true)}>
          {t('أيوه، موافق', 'Yes, message me')}
        </button>
        <button className={styles.no} disabled={state === 'busy'} onClick={() => void answer(false)}>
          {t('لأ، مش موافق', 'No, do not message me')}
        </button>
      </div>
      {state === 'failed' && (
        <p role="alert" className={styles.failed}>
          {t('ماحصلش حاجة. جرّب تاني أو اطلب لينك جديد من النادي.', 'That did not go through. Try again, or ask the club for a new link.')}
        </p>
      )}
    </>
  );
}
