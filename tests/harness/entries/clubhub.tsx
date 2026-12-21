// Test-only entry: renders the REAL club hub (the «أنديتي» screen) with a synthetic
// directory, so a typed name sitting inside an Arabic sentence can be checked at 390
// without a session, a network or a database.
import {createRoot} from 'react-dom/client';
import React from 'react';
import ClubHub from '../../../app/club-hub';

const params = new URLSearchParams(location.search);
const lang = params.get('lang') === 'en' ? 'en' : 'ar';
localStorage.setItem('gymos.language', lang);
localStorage.setItem('gymos.public-theme', 'dark');

// The name the live account actually carries: Latin words and a parenthesised pair, the
// shape that broke inside the Arabic greeting.
const account = params.get('name') ?? 'Test Club Owner (delete me)';
const clubName = params.get('club') ?? 'TEST CLUB 2 — write and restore check / نادي اختبار ٢';
// «active» = paid period running with renewal on; «cancelled» = renewal already off, access
// still running to the same end date. The cancel block only exists on a real period.
const licenceState = params.get('licence') === 'cancelled' ? 'cancelled' : 'active';

const data: any = {
  account: {name: account, email: 'owner@example.com', avatarUrl: null, uploadedAvatar: false},
  platform: false,
  ownerComplimentary: false,
  trialUsed: true,
  clubs: [{
    id: 'club-1',
    name: clubName,
    role: 'owner',
    license: {plan_id: 'basic', mode: 'monthly', status: 'active', ends_at: '2027-01-15', cancelled_at: licenceState === 'cancelled' ? '2026-12-20' : null},
    requests: [],
    members: [],
  }],
  plans: [],
  settings: {payload: {}, revision: 0},
  orders: [],
  events: [],
};

createRoot(document.getElementById('r')!).render(
  React.createElement(ClubHub, {
    data,
    ar: lang === 'ar',
    busy: false,
    message: '',
    failed: false,
    // Every action the hub would post is recorded here instead of going to the API, so a
    // spec can assert the exact action name and club a tap produces.
    onAction: async (body: Record<string, unknown>) => {
      const w = window as unknown as {__actions?: Record<string, unknown>[]};
      w.__actions = [...(w.__actions ?? []), body];
    },
    onLanguage: () => {},
    theme: 'dark',
    onTheme: () => {},
  }),
);
