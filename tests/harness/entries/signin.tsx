// Test-only entry: renders the REAL sign-in screen so the accessible names on it can
// be checked in both languages and both themes without a network or a database.
//
// The language comes from the server's own config first (serveBundle knows whether it is
// serving the Arabic or the English page, and says so in window.__HARNESS_LANG__), and a
// ?lang= query overrides it. It used to come from the query alone, so an entry served as
// English at a URL with no query rendered Arabic, and only the specs that remembered to
// append ?lang=en saw English.
import {createRoot} from 'react-dom/client';
import React from 'react';
import Login from '../../../app/sign-in/login';

const params = new URLSearchParams(location.search);
const served = (window as unknown as {__HARNESS_LANG__?: string}).__HARNESS_LANG__;
const asked = params.get('lang');
const lang = asked === 'en' || asked === 'ar' ? asked : served === 'en' ? 'en' : 'ar';
const theme = params.get('theme') === 'light' ? 'light' : 'dark';
localStorage.setItem('gymos.language', lang);
localStorage.setItem('gymos.public-theme', theme);

createRoot(document.getElementById('r')!).render(
  React.createElement(Login, {initialLang: lang as 'ar' | 'en'}),
);
