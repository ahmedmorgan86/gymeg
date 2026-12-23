"use client";
import {useSyncExternalStore} from 'react';
import {resolvePublicTheme} from './lib/public-theme-bootstrap';

// One theme for every public page: the reader's stored choice wins, and the system
// preference decides only while nothing is stored. Every page used to pass its own
// default to usePreference ('light' on the home page, 'dark' everywhere else), so a
// visitor who had never chosen could get a different theme on the next page. This hook
// is the single place that answers the question.
const KEY = 'gymos.public-theme';

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('gymos-preference', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('gymos-preference', callback);
  };
}

// The hook used to answer this itself (localStorage, then the system preference) while the attribute
// on <html> was answered from the cookie, so the two disagreed whenever the cookie was the only
// stored value - which is every page load after the first on /sign-in. One resolver now answers both.
function snapshot(): 'light' | 'dark' {
  return resolvePublicTheme();
}

export function usePublicTheme() {
  const theme = useSyncExternalStore(subscribe, snapshot, () => 'dark' as const);
  const setTheme = (next: 'light' | 'dark') => {
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    // The cookie is what the server reads, and it is written here - on the one action that is a
    // choice - and nowhere else, so a first visit never freezes the system preference (23 Dec 2026).
    try {
      document.cookie = `${KEY}=${next}; path=/; max-age=31536000; samesite=lax`;
    } catch {}
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    try {
      window.dispatchEvent(new Event('gymos-preference'));
    } catch {}
  };
  return [theme, setTheme] as const;
}
