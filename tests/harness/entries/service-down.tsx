// Test-only entry: renders the REAL outage screen so it can be looked at in both languages and
// both widths without a network, a database or an actual outage. This is the one screen whose
// pixels cannot be produced from the served site, because forcing it there would mean breaking
// the auth server on purpose.
import {createRoot} from 'react-dom/client';
import React from 'react';
import ServiceDown from '../../../app/service-down';

const params = new URLSearchParams(location.search);
const lang = params.get('lang') === 'en' ? 'en' : 'ar';
const theme = params.get('theme') === 'light' ? 'light' : 'dark';
document.documentElement.lang = lang;
document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
localStorage.setItem('gymos.language', lang);
localStorage.setItem('gymos.public-theme', theme);

createRoot(document.getElementById('r')!).render(React.createElement(ServiceDown, {en: lang === 'en'}));
