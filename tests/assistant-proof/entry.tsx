// Test-only entry for the assistant proof: the REAL assistant panel, mounted the way
// the workspace mounts it (one section id, one navigate callback), over a neutral
// screen frame that names the section. No database, no session, no model.
import {createRoot} from 'react-dom/client';
import React from 'react';
import AssistantPanel from '../../app/assistant-panel';
import {GUIDE_SECTIONS, guideFor} from '../../app/lib/assistant-guide';
import {composeAssistantReply} from '../../app/lib/assistant-reply';
import {SECTION_IDS} from '../../app/lib/assistant-guide';

const params = new URLSearchParams(location.search);
const ar = params.get('lang') !== 'en';
const initial = params.get('section') ?? 'overview';
const fixtureReply = params.get('modelReply');
const guideReason = (params.get('guideReason') ?? undefined) as 'cap' | 'busy' | 'unavailable' | undefined;

const realFetch = window.fetch.bind(window);
window.fetch = async (input: any, init?: any) => {
  const url = typeof input === 'string' ? input : String(input?.url ?? '');
  if (url.startsWith('/api/assistant')) {
    const body = JSON.parse(String(init?.body ?? '{}')) as {message: string; section?: string; lang?: 'ar' | 'en'};
    const section = body.section && SECTION_IDS.includes(body.section) ? body.section : undefined;
    const reply = composeAssistantReply({
      message: body.message,
      section,
      lang: body.lang === 'en' ? 'en' : 'ar',
      model: fixtureReply ? {ok: true, reply: fixtureReply} : null,
      guideReason,
    });
    return new Response(
      JSON.stringify({
        reply: reply.reply,
        action: reply.section ? {type: 'open', section: reply.section} : null,
        source: reply.source,
        ...(reply.notice ? {notice: reply.notice} : {}),
      }),
      {status: 200, headers: {'content-type': 'application/json'}},
    );
  }
  if (url.startsWith('/api/')) return new Response('{}', {status: 404, headers: {'content-type': 'application/json'}});
  return realFetch(input, init);
};

function Frame() {
  const [section, setSection] = React.useState(initial);
  const entry = guideFor(section);
  return React.createElement(
    'div',
    {style: {fontFamily: 'Cairo, sans-serif', padding: '28px', background: '#f6f4fb', minHeight: '100vh'}},
    React.createElement('div', {style: {fontSize: 12, color: '#6c6b80', letterSpacing: '.08em'}}, ar ? 'مساحة النادي' : 'CLUB WORKSPACE'),
    React.createElement('h1', {style: {fontSize: 26, margin: '6px 0 2px'}}, entry ? (ar ? entry.ar : entry.en) : section),
    React.createElement('p', {style: {fontSize: 14, color: '#4a4958', maxWidth: 620, lineHeight: 1.8}}, entry ? (ar ? entry.doesAr : entry.doesEn) : ''),
    React.createElement('p', {style: {fontSize: 12, color: '#6c6b80', marginTop: 18}}, `section: ${section}`),
    React.createElement(AssistantPanel, {
      ar,
      section,
      onNavigate: (id: string) => {
        setSection(id);
        (window as any).__navigated = id;
      },
      canManage: true,
      isAdmin: true,
    }),
    React.createElement('div', {style: {marginTop: 24, display: 'flex', flexWrap: 'wrap', gap: 6}}, ...GUIDE_SECTIONS.map((s) =>
      React.createElement('button', {key: s.id, onClick: () => setSection(s.id), style: {fontSize: 10, padding: '2px 6px'}}, s.id)
    )),
  );
}

createRoot(document.getElementById('r')!).render(React.createElement(Frame));
