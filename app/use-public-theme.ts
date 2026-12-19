"use client";
import {useSyncExternalStore} from 'react';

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

function systemTheme(): 'light' | 'dark' {
  try {
    return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function snapshot(): 'light' | 'dark' {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {}
  return systemTheme();
}

export function usePublicTheme() {
  const theme = useSyncExternalStore(subscribe, snapshot, () => 'dark' as const);
  const setTheme = (next: 'light' | 'dark') => {
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    try {
      window.dispatchEvent(new Event('gymos-preference'));
    } catch {}
  };
  return [theme, setTheme] as const;
}
