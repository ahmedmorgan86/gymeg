'use client';
import {useCallback, useEffect} from 'react';

// Hands the browser back to the app. The App Link should have done this before the page was
// ever shown; when it did not (a phone that has not verified the link yet, or a build without
// the filter), an intent:// URL asks Android for that package by name. The query string is
// passed through untouched, so the app receives the same single-use handoff code it would have
// received from the link.
//
// The intent carries a fallback URL. Without one, a phone that does not have the package
// installed gets a Chrome error page ("This site can't be reached") instead of this page - and
// that phone is exactly the one this page exists for. Chrome sends an unresolvable intent to
// S.browser_fallback_url, which is this page with the FAILED_MARKER hash. The marker matters:
// the page retries the intent on arrival, so falling back to the plain URL would loop. With the
// marker the page renders once, explains what to do, and leaves the button as a deliberate retry.
const APP_PACKAGE = 'com.pushtorq.management';
const CALLBACK_PATH = '/auth/mobile/callback/management';
const SITE_ORIGIN = 'https://gymeg.com';
const FAILED_MARKER = '#app-not-installed';

export default function OpenInApp({lang}: {lang: 'ar' | 'en'}) {
  const openApp = useCallback(() => {
    const query = typeof window === 'undefined' ? '' : window.location.search;
    const origin = typeof window === 'undefined' ? SITE_ORIGIN : window.location.origin;
    const fallback = encodeURIComponent(`${origin}${CALLBACK_PATH}${FAILED_MARKER}`);
    try {
      window.location.replace(
        `intent://gymeg.com${CALLBACK_PATH}${query}#Intent;scheme=https;package=${APP_PACKAGE};S.browser_fallback_url=${fallback};end`,
      );
    } catch {
      // A browser that does not understand intent:// leaves the page where it is.
    }
  }, []);
  // Once, on arrival: a second automatic attempt would fight someone who came back to read it.
  // Skipped when Chrome has already bounced us back here from a failed intent, which is the
  // difference between landing on this page and looping on it.
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === FAILED_MARKER) return;
    openApp();
  }, [openApp]);
  // The line under the button is always rendered, not held behind a "we tried" flag: the handoff
  // above runs on arrival, so the only person who reads this line is the one the intent:// did
  // not take anywhere. A flag would mean setting state from the mount effect, which cascades a
  // render for a line that is already true by the time the effect runs.
  return (
    <p>
      <button
        type="button"
        onClick={openApp}
        style={{
          fontSize: '1rem',
          fontWeight: 600,
          padding: '0.75rem 1.5rem',
          borderRadius: '0.75rem',
          minHeight: '48px',
          border: '2px solid currentColor',
          background: 'transparent',
          color: 'inherit',
          cursor: 'pointer',
        }}
      >
        {lang === 'ar' ? 'افتح تطبيق GymEG إدارة النادي' : 'Open the GymEG Management app'}
      </button>
      <span style={{display: 'block', opacity: 0.7, marginTop: '0.75rem'}}>
        {lang === 'ar'
          ? 'لو مفيش حاجة حصلت، التطبيق مش مسجّل على الرابط ده على الموبايل ده بعد — حدّث التطبيق من gymeg.com/downloads.'
          : 'If nothing happened, the app is not registered for this link on this phone yet. Update it from gymeg.com/downloads.'}
      </span>
    </p>
  );
}
