"use client";
import {useEffect} from 'react';
import {PUBLIC_THEME_COOKIE,resolvePublicTheme,type PublicTheme} from './lib/public-theme-bootstrap';

// One source for the public pages' theme: the reader's own choice, stored under the key the
// rest of the site already writes (gymos.public-theme). The system preference is only the
// default while nothing is stored, so a page can never disagree with the toggle in the header.
// It writes the resolved value onto <html data-theme>, which is the hook the stylesheets read.
//
// The cookie of the same name carries an explicit choice to the server, which cannot read
// localStorage: app/layout.tsx reads it and ships <html data-theme> in the document itself. The
// toggle writes it (app/use-public-theme.ts), and only the toggle: a visit that has not chosen has
// no cookie, so the inline bootstrap decides from the system preference without freezing it.
const KEY = PUBLIC_THEME_COOKIE;

// The resolution itself lives in app/lib/public-theme-bootstrap.ts, so the attribute written here and
// the value use-public-theme.ts hands to the shells cannot disagree (23 December 2026).
function resolve(): PublicTheme {
  return resolvePublicTheme();
}


function apply() {
  const theme = resolve();
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  // 23 December 2026: the resolved value used to be written into the cookie here, on the first visit.
  // That turned the system preference into a stored choice nobody made: a reader whose OS was dark,
  // arriving while the page opened light, was pinned to light for good. The cookie is the record of an
  // explicit choice now - the toggle writes it (use-public-theme's setTheme) and nothing else does, so
  // until somebody presses the button the system stays the source and no cookie exists to outvote it.
}

export default function PublicThemeSync() {
  useEffect(() => {
    apply();
    const onChange = () => apply();
    window.addEventListener('storage', onChange);
    window.addEventListener('gymos-preference', onChange);
    // A browser without matchMedia (an old WebView, or a DOM without it) still gets the
    // stored choice and the toggle: the media query is only the default while nothing is stored.
    const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;
    media?.addEventListener?.('change', onChange);
    return () => {
      window.removeEventListener('storage', onChange);
      window.removeEventListener('gymos-preference', onChange);
      media?.removeEventListener?.('change', onChange);
    };
  }, []);
  return null;
}
