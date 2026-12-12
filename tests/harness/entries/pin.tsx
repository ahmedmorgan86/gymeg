// Test-only entry: the member PIN form on its own, so the six-box entry can be driven
// in both languages without a session. It renders the real component the member app uses.
import {createRoot} from 'react-dom/client';
import React from 'react';
import MemberPinForm from '../../../app/member/member-pin-form';

const params = new URLSearchParams(location.search);
const lang = params.get('lang') === 'en' ? 'en' : 'ar';
localStorage.setItem('gymos.language', lang);

createRoot(document.getElementById('r')!).render(
  React.createElement(MemberPinForm, {ar: lang === 'ar', mandatory: false, onChanged: () => {}}),
);
