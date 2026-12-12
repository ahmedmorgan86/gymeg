// Test-only entry: renders the REAL sign-in screen so the accessible names on it can
// be checked in both languages and both themes without a network or a database.
import {createRoot} from 'react-dom/client';
import React from 'react';
import Login from '../../../app/sign-in/login';

const params = new URLSearchParams(location.search);
const lang = params.get('lang') === 'en' ? 'en' : 'ar';
const theme = params.get('theme') === 'light' ? 'light' : 'dark';
localStorage.setItem('gymos.language', lang);
localStorage.setItem('gymos.public-theme', theme);

createRoot(document.getElementById('r')!).render(
  React.createElement(Login, {initialLang: lang as 'ar' | 'en'}),
);
