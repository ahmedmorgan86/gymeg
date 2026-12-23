'use client';
import { AutomaticWhatsAppPanel } from '../whatsapp-panel';
import type { GymState } from '../lib/domain';
import { presetThemeStyle } from '../lib/club-design';
import type { ThemeId } from '../lib/themes';
import type { CSSProperties } from 'react';

const member = (id: string, name: string, phone: string, extra: Record<string, unknown> = {}) => ({
  id, name, phone, branch: 'main', joined: '2026-01-10', expires: '2026-12-31', demo: false, archived: false, consent: true, ...extra,
});

const state: GymState = {
  schema: 1,
  settings: { name: 'نادي الاختبار', currency: 'EGP', timezone: 'Africa/Cairo', logo: null },
  branches: [{ id: 'main', name: 'الفرع الرئيسي' }],
  members: [
    member('f-agreed', 'منى محمد', '01000000001', { whatsapp: { enabled: true, at: '2026-12-10T09:00:00Z', actor: 'member' } }),
    member('f-staff-yes', 'هالة فؤاد', '01000000006', { whatsapp: { enabled: true, at: '2026-12-09T09:00:00Z', actor: 'staff' } }),
    member('f-refused', 'كريم علي', '01000000002', { whatsapp: { enabled: false, at: '2026-12-11T09:00:00Z', actor: 'staff' } }),
    member('f-member-no', 'ياسر منير', '01000000007', { whatsapp: { enabled: false, at: '2026-12-12T09:00:00Z', actor: 'member' } }),
    member('f-never-1', 'سارة حسن', '01000000003'),
    member('f-never-2', 'أحمد سمير', '01000000004'),
    member('f-never-3', 'نورهان خالد', '01000000005'),
  ],
  visits: [], payments: [], classes: [], pulse: [], events: [], receipts: [],
};

export default function PanelFixture({ ar = true, theme = 'violet' }: { ar?: boolean; theme?: ThemeId }) {
  return (
    <main
      className={'panel-fixture ' + (theme === 'pushtorq-light' ? '' : 'theme-dark')}
      data-theme={theme === 'pushtorq-light' ? 'light' : 'dark'}
      style={{ padding: 16, maxWidth: 1280, margin: '0 auto', background: 'var(--bg)', color: 'var(--text)', minHeight: '100vh', ...(presetThemeStyle(theme) as CSSProperties) }}
    >
      <AutomaticWhatsAppPanel
        state={state}
        owner="fixture-owner"
        branch="main"
        ar={ar}
        role="owner"
        automationEnabled
        initialTab="notifications"
        mutate={async () => true}
      />
    </main>
  );
}
