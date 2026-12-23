"use client";
import {useEffect} from 'react';
import {PUBLIC_THEME_COOKIE,resolvePublicTheme,type PublicTheme} from './lib/public-theme-bootstrap';

// One source for the public pages' theme: the reader's own choice, stored under the key the
// rest of the site already writes (gymos.public-theme). The system preference is only the
// default while nothing is stored, so a page can never disagree with the toggle in the header.
// It writes the resolved value onto <html data-theme>, which is the hook the stylesheets read.
//
// It also mirrors the resolved value into a cookie of the same name. The server cannot read
// localStorage, so without the mirror the document ships with no palette and the reader sees the
// placeholder paint before this effect runs. app/layout.tsx reads the cookie, and the inline
// bootstrap in the same file covers the visits that have no cookie yet.
const KEY = PUBLIC_THEME_COOKIE;

// The resolution itself lives in app/lib/public-theme-bootstrap.ts, so the attribute written here and
// the value use-public-theme.ts hands to the shells cannot disagree (23 December 2026).
function resolve(): PublicTheme {
  return resolvePublicTheme();
}

function mirror(theme: PublicTheme) {
  try {
    if (document.cookie.indexOf(`${KEY}=${theme}`) !== -1) return;
    document.cookie = `${KEY}=${theme}; path=/; max-age=31536000; samesite=lax`;
  } catch {}
}

function apply() {
  const theme = resolve();
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  mirror(theme);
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
