// Test-only entry: renders the REAL Workspace component with a synthetic club and a
// stubbed /api/workspace, so browser tests need no database, no auth and no network.
import {createRoot} from 'react-dom/client';
import React from 'react';
import {randomUUID} from './uuid';
import Workspace from '../../../app/workspace';
import {emptyState, applyOperation} from '../../../app/lib/domain';
import {defaultClubDesign} from '../../../app/lib/club-design';
import {computeStoredSummary} from '../../../app/lib/member-summary-model';

const params = new URLSearchParams(location.search);
const role = params.get('role') ?? 'owner';
const at = '2026-03-15T12:00:00.000Z';
const day = '2026-03-15';

const op = (state: any, type: string, extra: Record<string, unknown> = {}) =>
  applyOperation(state, {type, branch: 'main', ...extra} as any, at, 'QA', randomUUID);

function buildState() {
  let s: any = op(emptyState(), 'member.save', {name: 'عضو اختبار / Test member', phone: '01000000001', joined: day, expires: '2026-12-31'});
  s = op(s, 'card.issue', {id: s.members[0].id});
  s = op(s, 'plan.save', {name: 'باقة اختبار / Test plan', days: 30, visits: null, minor: 10000});
  s = op(s, 'plan.assign', {id: s.members[0].id, plan: s.plans[0].id, start: day, due: '2026-12-31', paid: 0, method: 'cash', startMode: 'replaceCurrent', confirmReplace: true});
  for (let i = 0; i < 6; i++) {
    s = op(s, 'class.add', {title: 'حصة ' + i + ' / Class ' + i, at: new Date(Date.parse(at) + (i % 5) * 864e5 + 36e5 * (i + 1)).toISOString(), capacity: 12, minutes: 60, coach: 'مدرب'});
  }
  // Extra members on demand (?members=N) for table layering and scrolling checks.
  const extraMembers = Number(params.get('members') ?? 0);
  for (let i = 1; i <= extraMembers; i++) {
    s = op(s, 'member.save', {name: 'Test member ' + i, phone: '010000001' + String(i).padStart(2, '0'), joined: day, expires: '2026-12-31'});
  }
  // A member with a few card-history rows (?cards=1) for the profile card panel.
  if (params.get('cards') === '1') {
    const firstId = s.members[0].id;
    s = op(s, 'card.replace', {id: firstId, confirm: true, reason: 'Lost card', code: 'SAMPLE-00002'});
    s = op(s, 'card.restore', {id: firstId, confirm: true, reason: 'Old card found', code: s.members[0].card});
  }
  // A long mixed-direction name for the card preview (?name=...).
  const overrideName = params.get('name');
  if (overrideName) s.members[0].name = overrideName;
  const logoParam = params.get('logo');
  if (logoParam) (s.settings as any).logo = logoParam;
  s.settings.theme = params.get('theme') ?? 'pushtorq-light';
  if (params.get('design') === '1') s.settings.design = {...defaultClubDesign('pushtorq-light' as never), fontSize: 19};
  return s;
}

const state = buildState();
const license = {mode: 'perpetual', status: 'active', starts_at: '2026-01-01T00:00:00Z', ends_at: null, maintenance_until: null};
const packet = {
  state: {...state, events: [], receipts: []},
  revision: 5,
  user: {id: 'staff', name: 'tester'},
  owner: 't-A',
  role,
  admin: role === 'owner',
  serverNow: Date.parse(at),
  license: {...license, writable: true, state: 'active', maintenance: false},
};

const realFetch = window.fetch.bind(window);
window.fetch = async (input: any, init?: any) => {
  const url = typeof input === 'string' ? input : String(input?.url ?? '');
  if (url.startsWith('/api/workspace/member-detail')) {
    const member = new URL(url, location.origin).searchParams.get('member') ?? '';
    const found = packet.state.members.find((x: any) => x.id === member);
    const stored = found ? computeStoredSummary(packet.state, found, at) : null;
    return new Response(JSON.stringify({status: 'ok', stored, invoices: [], payments: []}), {status: 200, headers: {'content-type': 'application/json'}});
  }
  if (url.startsWith('/api/workspace')) {
    return new Response(JSON.stringify(packet), {status: 200, headers: {'content-type': 'application/json'}});
  }
  if (url.startsWith('/api/')) {
    return new Response('{"error":"test-stub"}', {status: 404, headers: {'content-type': 'application/json'}});
  }
  return realFetch(input, init);
};

createRoot(document.getElementById('r')!).render(React.createElement(Workspace));
