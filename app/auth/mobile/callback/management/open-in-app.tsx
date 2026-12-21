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
// The intent carries a fallback URL, and it points at the downloads page rather than back at this
// one. Without a fallback, an intent naming a package that is not installed does nothing at all on
// Android: no store, no page, no change, and the person is left looking at a button that did not
// respond. With it, a tap always does something - the app opens when it is there, and the page that
// explains how to get it opens when it is not. The fallback is not this page on purpose: this page
// retries the intent on arrival, so falling back to itself would loop.
const DOWNLOADS_URL = 'https://gymeg.com/downloads';

function intentUrlFor(callbackPath: string, appPackage: string, query: string) {
  return `intent://gymeg.com${callbackPath}${query}#Intent;scheme=https;package=${appPackage};S.browser_fallback_url=${encodeURIComponent(DOWNLOADS_URL)};end`;
}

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
  const openApp = useCallback(() => {
    const query = typeof window === 'undefined' ? '' : window.location.search;
    try {
      window.location.replace(intentUrlFor(callbackPath, appPackage, query));
    } catch {
      // A browser that does not understand intent:// leaves the page where it is.
    }
  }, [appPackage, callbackPath]);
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
      <button
        type="button"
        onClick={openApp}
        data-intent-url={intentUrlFor(callbackPath, appPackage, '')}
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
