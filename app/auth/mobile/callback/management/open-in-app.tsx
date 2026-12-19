'use client';
import {useCallback, useEffect, useState} from 'react';

// Hands the browser back to the app. The App Link should have done this before the page was
// ever shown; when it did not (a phone that has not verified the link yet, or a build without
// the filter), an intent:// URL asks Android for that package by name. The query string is
// passed through untouched, so the app receives the same single-use handoff code it would have
// received from the link.
const APP_PACKAGE = 'com.pushtorq.management';
const CALLBACK_PATH = '/auth/mobile/callback/management';

export default function OpenInApp() {
  const [tried, setTried] = useState(false);
  const openApp = useCallback(() => {
    const query = typeof window === 'undefined' ? '' : window.location.search;
    setTried(true);
    try {
      window.location.replace(`intent://gymeg.com${CALLBACK_PATH}${query}#Intent;scheme=https;package=${APP_PACKAGE};end`);
    } catch {
      // A browser that does not understand intent:// leaves the page where it is.
    }
  }, []);
  // Once, on arrival: a second automatic attempt would fight someone who came back to read it.
  useEffect(() => {
    openApp();
  }, [openApp]);
  return (
    <p>
      <button type="button" onClick={openApp} style={{fontSize: '1rem', padding: '0.75rem 1.5rem', borderRadius: '0.75rem'}}>
        افتح تطبيق GymEG إدارة النادي
      </button>
      {tried && <span style={{display: 'block', opacity: 0.7, marginTop: '0.75rem'}}>لو مفيش حاجة حصلت، التطبيق مش مسجّل على الرابط ده على الموبايل ده بعد — حدّث التطبيق من gymeg.com/downloads.</span>}
    </p>
  );
}
