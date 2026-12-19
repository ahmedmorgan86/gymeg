'use client';
import { useSyncExternalStore } from 'react';
import MemberConsole from '../member-console';
import { addDays, dayAt, type GymState } from '../lib/domain';
import { presetThemeStyle } from '../lib/club-design';
import type { ThemeId } from '../lib/themes';
import type { CSSProperties } from 'react';

/**
 * The member console, rendered from made-up members so its screens can be looked at in CI
 * (the Screens workflow builds this tree and captures `/panel-fixture?view=console`) and
 * without a session, a database or a club. It writes nothing: `mutate` answers true and
 * `reload` does nothing, so a click in the fixture can never reach a real club.
 *
 * Three members cover what the visit strip has to say at a glance:
 *   f-steady    a visit in every one of the last eight weeks  → «منتظم»
 *   f-drifting  last visit 34 days ago                        → «منقطع»
 *   f-new       joined today, never checked in                → «لا زيارات بعد»
 */
const member = (id: string, name: string, phone: string, joined: string, expires: string) => ({
  id, name, phone, branch: 'main', joined, expires, demo: false, archived: false, consent: true,
});

const today = dayAt(new Date().toISOString(), 'Africa/Cairo');

const visit = (who: string, index: number, day: string) => ({
  id: `fixture-visit-${who}-${index}`, member: who, day, at: `${day}T18:00:00+02:00`, branch: 'main',
});

// Days are built back from today so the strip never goes stale as the fixture ages.
const recent = (who: string, offsets: number[]) => offsets.map((offset, index) => visit(who, index, addDays(today, -offset)));

const state: GymState = {
  schema: 1,
  settings: { name: 'نادي الاختبار', currency: 'EGP', timezone: 'Africa/Cairo', logo: null },
  branches: [{ id: 'main', name: 'الفرع الرئيسي' }],
  members: [
    member('f-steady', 'منى محمد', '01000000001', addDays(today, -200), addDays(today, 40)),
    member('f-drifting', 'كريم علي', '01000000002', addDays(today, -300), addDays(today, 12)),
    member('f-new', 'سارة حسن', '01000000003', today, addDays(today, 30)),
  ],
  visits: [
    ...recent('f-steady', [1, 4, 8, 11, 15, 18, 22, 25, 29, 32, 36, 39, 43, 46, 50, 53]),
    ...recent('f-drifting', [34, 40, 47, 54, 61, 68]),
  ],
  payments: [], classes: [], pulse: [], events: [], receipts: [],
};

// The console reads the clock, so it is drawn in the browser and not in the server's HTML: the
// server snapshot is `false` and the client's is `true`, which is the one hydration-safe way to
// ask "am I mounted" without a setState inside an effect.
const subscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

export default function ConsoleFixture({ ar = true, theme = 'violet' }: { ar?: boolean; theme?: ThemeId }) {
  const mounted = useSyncExternalStore(subscribe, onClient, onServer);
  return (
    <main className={theme === 'pushtorq-light' ? '' : 'theme-dark'} dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'} style={{ padding: 16, maxWidth: 1280, margin: '0 auto', minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)', ...(presetThemeStyle(theme) as CSSProperties) }}>
      {mounted && (
        <MemberConsole
          state={state}
          branch="main"
          owner="fixture-owner"
          actor="fixture-owner"
          role="owner"
          busy={false}
          ar={ar}
          mutate={async () => true}
          reload={async () => {}}
        />
      )}
    </main>
  );
}
