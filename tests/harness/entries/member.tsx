// Test-only entry: renders the REAL member app against a synthetic member and a stubbed
// /api/member-portal. The stub is steered by the page URL so one bundle serves every cell:
//   visits=N     N recorded visits, newest last
//   sessions=N   the newest visit carries N sessions
//   delay=MS     the first portal answer takes this long
//   mode=auth    the portal answers 401 (signed out)  |  mode=down  the portal request fails
import {createRoot} from 'react-dom/client';
import React from 'react';
import {randomUUID} from './uuid';
import MemberApp from '../../../app/member/member-app';
import {emptyState, applyOperation} from '../../../app/lib/domain';
import {memberView} from '../../../app/lib/member-view';

const params = new URLSearchParams(location.search);
const at = '2026-03-15T12:00:00.000Z';
const op = (state: any, type: string, extra: Record<string, unknown> = {}) =>
  applyOperation(state, {type, branch: 'main', ...extra} as any, at, 'QA', randomUUID);

let s: any = op(emptyState(), 'member.save', {name: 'Demo member 01 / عضو تجريبي 01', phone: '01000000001', joined: '2026-01-01', expires: '2026-12-31'});
s.settings.name = 'Demo Fitness Club';
s = op(s, 'card.issue', {id: s.members[0].id});
const memberId = s.members[0].id;
// logo=url puts a served club logo on the fixture, the shape a real read now carries.
if (params.get('logo') === 'url') s.settings.logo = '/api/club-logo?v=0123456789abcdef';

// staff=N staff messages in the member's thread, the newest at staffAt; seenAt=ISO puts the
// member's server-side read marker where a test needs it. Together they separate a phone that
// has never read from one whose marker is old.
const staffCount = Number(params.get('staff') ?? 0);
const staffAt = params.get('staffAt') ?? '2026-03-15T11:00:00.000Z';
if (staffCount) {
  s.community = {posts: [], messages: Array.from({length: staffCount}, (_, i) => ({
    id: 'staff-' + i, branch: 'main', member: memberId, side: 'staff', actor: 'staff',
    text: 'Staff message ' + (i + 1),
    at: new Date(Date.parse(staffAt) - (staffCount - 1 - i) * 60000).toISOString(),
  }))};
}
const serverSeenAt = params.get('seenAt');
if (serverSeenAt) s.members[0].messagesSeenAt = serverSeenAt;
const view: any = memberView(s, memberId, 'main', at);
const count = Number(params.get('visits') ?? 0);
view.visits = Array.from({length: count}, (_, i) => {
  const day = new Date(Date.parse('2026-03-14T08:00:00.000Z') - (count - 1 - i) * 864e5);
  // alternate morning and evening so both meridiems (ص / م, AM / PM) are on screen
  if (i % 2) day.setUTCHours(17, 40);
  const start = day.toISOString();
  const end = new Date(day.getTime() + 36e5).toISOString();
  return {id: 'v' + i, member: memberId, branch: 'main', day: start.slice(0, 10), at: start, leftAt: end};
});
const sessions = Number(params.get('sessions') ?? 0);
if (sessions && view.visits.length) {
  const last = view.visits[view.visits.length - 1];
  last.sessions = Array.from({length: sessions}, (_, i) => ({
    at: new Date(Date.parse(last.at) + i * 18e5).toISOString(),
    leftAt: new Date(Date.parse(last.at) + i * 18e5 + 9e5).toISOString(),
  }));
}
const payload = {...view, selected: 'main', clubs: [{id: 'main'}]};

const delay = Number(params.get('delay') ?? 0);
const mode = params.get('mode') ?? 'ok';
(window as any).__portalCalls = 0;
(window as any).__seenPosts = [];
const realFetch = window.fetch.bind(window);
window.fetch = async (input: any, init?: any) => {
  const url = typeof input === 'string' ? input : String(input?.url ?? '');
  if (url.startsWith('/api/member-portal')) {
    (window as any).__portalCalls++;
    if (mode === 'down') throw new TypeError('Failed to fetch');
    await new Promise((r) => setTimeout(r, delay));
    // When the answer reached the page, so a spec can measure the form against the answer
    // instead of against the runner's wall clock.
    (window as any).__portalAnsweredAt = performance.now();
    if (mode === 'auth') return new Response('{"error":"auth"}', {status: 401, headers: {'content-type': 'application/json'}});
    return new Response(JSON.stringify(payload), {status: 200, headers: {'content-type': 'application/json'}});
  }
  if (url.startsWith('/api/member-messages-seen')) {
    // The read position the app reports, so a test can see the write and not just the badge.
    (window as any).__seenPosts.push(JSON.parse(init?.body ?? '{}'));
    return new Response('{"ok":true}', {status: 200, headers: {'content-type': 'application/json'}});
  }
  if (url.startsWith('/api/') || url.startsWith('/__gymeg')) {
    return new Response('{"error":"test-stub"}', {status: 404, headers: {'content-type': 'application/json'}});
  }
  return realFetch(input, init);
};

createRoot(document.getElementById('r')!).render(React.createElement(MemberApp));
