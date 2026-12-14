'use client';
import {useState} from 'react';
import styles from './consent.module.css';

/**
 * Two buttons and nothing else. The answer is written by the server from the signed token;
 * this only posts the token and the member's choice, then shows what the server said.
 */
export default function ConsentButtons({token, current, lang}: {token: string; current: string; lang: 'ar' | 'en'}) {
  const t = (ar: string, en: string) => (lang === 'en' ? en : ar);
  const [state, setState] = useState<'idle' | 'busy' | 'done-yes' | 'done-no' | 'failed'>(current === 'yes' ? 'done-yes' : current === 'no' ? 'done-no' : 'idle');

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

  return (
    <>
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
