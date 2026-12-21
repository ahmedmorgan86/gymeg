'use client';
import {useCallback, useEffect} from 'react';

// Hands the browser back to the app. The App Link should have done this before the page was
// ever shown; when it did not (a phone that has not verified the link yet, or a build without
// the filter), an intent:// URL asks Android for that package by name. The query string is
// passed through untouched, so the app receives the same single-use handoff code it would have
// received from the link.
const APP_PACKAGE = 'com.pushtorq.management';
const CALLBACK_PATH = '/auth/mobile/callback/management';

export default function OpenInApp() {
  const openApp = useCallback(() => {
    const query = typeof window === 'undefined' ? '' : window.location.search;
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
  // The line under the button is always rendered, not held behind a "we tried" flag: the handoff
  // above runs on arrival, so the only person who reads this line is the one the intent:// did
  // not take anywhere. A flag would mean setting state from the mount effect, which cascades a
  // render for a line that is already true by the time the effect runs.
  return (
    <p>
      <button type="button" onClick={openApp} style={{fontSize: '1rem', padding: '0.75rem 1.5rem', borderRadius: '0.75rem'}}>
        افتح تطبيق GymEG إدارة النادي
      </button>
      <span style={{display: 'block', opacity: 0.7, marginTop: '0.75rem'}}>لو مفيش حاجة حصلت، التطبيق مش مسجّل على الرابط ده على الموبايل ده بعد — حدّث التطبيق من gymeg.com/downloads.</span>
    </p>
  );
}
