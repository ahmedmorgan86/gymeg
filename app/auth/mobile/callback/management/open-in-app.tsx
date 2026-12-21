'use client';
import {useCallback, useEffect} from 'react';

// Hands the browser back to the app. The App Link should have done this before the page was
// ever shown; when it did not (a phone that has not verified the link yet, or a build without
// the filter), an intent:// URL asks Android for that package by name. The query string is
// passed through untouched, so the app receives the same single-use handoff code it would have
// received from the link.
//
// One component for all three apps, and every app-specific value is a prop: the package, the
// callback path it returns to, and the name the label uses. A copy-paste here opens the wrong
// app while still looking right in a screenshot, so the button also carries the intent URL it
// will fire as data-intent-url, which is what the render check asserts per page.
//
// The intent carries a fallback URL. Without one, a phone that does not have the package
// installed gets a Chrome error page ("This site can't be reached") instead of this page - and
// that phone is exactly the one this page exists for. Chrome sends an unresolvable intent to
// S.browser_fallback_url, which is this page with the FAILED_MARKER hash. The marker matters:
// the page retries the intent on arrival, so falling back to the plain URL would loop. With the
// marker the page renders once, explains what to do, and leaves the button as a deliberate retry.
const SITE_ORIGIN = 'https://gymeg.com';
const FAILED_MARKER = '#app-not-installed';

type AppName = {ar: string; en: string};

export default function OpenInApp({
  lang,
  appPackage,
  appName,
  callbackPath,
}: {
  lang: 'ar' | 'en';
  appPackage: string;
  appName: AppName;
  callbackPath: string;
}) {
  const intentPrefix = `intent://gymeg.com${callbackPath}#Intent;scheme=https;package=${appPackage}`;
  const openApp = useCallback(() => {
    const query = typeof window === 'undefined' ? '' : window.location.search;
    const origin = typeof window === 'undefined' ? SITE_ORIGIN : window.location.origin;
    const fallback = encodeURIComponent(`${origin}${callbackPath}${FAILED_MARKER}`);
    try {
      window.location.replace(
        `intent://gymeg.com${callbackPath}${query}#Intent;scheme=https;package=${appPackage};S.browser_fallback_url=${fallback};end`,
      );
    } catch {
      // A browser that does not understand intent:// leaves the page where it is.
    }
  }, [appPackage, callbackPath]);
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
        data-intent-url={intentPrefix}
        data-app-package={appPackage}
        data-callback-path={callbackPath}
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
        {lang === 'ar' ? `افتح ${appName.ar}` : `Open the ${appName.en} app`}
      </button>
      <span style={{display: 'block', opacity: 0.7, marginTop: '0.75rem'}}>
        {lang === 'ar'
          ? 'لو مفيش حاجة حصلت، التطبيق مش مسجّل على الرابط ده على الموبايل ده بعد — حدّث التطبيق من gymeg.com/downloads.'
          : 'If nothing happened, the app is not registered for this link on this phone yet. Update it from gymeg.com/downloads.'}
      </span>
    </p>
  );
}
