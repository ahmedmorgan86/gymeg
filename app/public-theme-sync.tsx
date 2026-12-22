"use client";
import {useEffect} from 'react';

// One source for the public pages' theme: the reader's own choice, stored under the key the
// rest of the site already writes (gymos.public-theme). The system preference is only the
// default while nothing is stored, so a page can never disagree with the toggle in the header.
// It writes the resolved value onto <html data-theme>, which is the hook the stylesheets read.
const KEY = 'gymos.public-theme';

function resolve(): 'light' | 'dark' {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {}
  if (stored === 'light' || stored === 'dark') return stored;
  try {
    return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function apply() {
  const theme = resolve();
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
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
