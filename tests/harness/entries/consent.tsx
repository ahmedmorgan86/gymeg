// Test-only entry: the REAL consent card, with a synthetic member, so the three states can be
// rendered at 390 and 1280 in both languages and both themes without a database, a session or a
// link that has to be minted first.
import {createRoot} from 'react-dom/client';
import React from 'react';
import ConsentCard from '../../../app/consent/[token]/consent-card';

const params = new URLSearchParams(location.search);
const lang = params.get('lang') === 'en' ? 'en' : 'ar';
const state = params.get('state') ?? 'never'; // never | yes | no
const by = params.get('by') === 'staff' ? 'staff' : 'member';

// The harness shell is not a Next page, so it carries no title of its own; axe flags that as a
// serious violation and it would hide a real one. Set it here so the shell is honest.
document.title = 'GymEG — consent';
localStorage.setItem('gymos.language', lang);

createRoot(document.getElementById('r')!).render(
  React.createElement(ConsentCard, {
    token: 'harness-token',
    club: 'Morgan Club',
    firstName: lang === 'en' ? 'Ahmed' : 'أحمد',
    lang,
    current: state,
    answeredAt: state === 'never' ? '' : '2026-12-21T09:15:00.000Z',
    byMember: by === 'member',
  }),
);
