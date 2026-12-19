import { notFound } from 'next/navigation';
import PanelFixture from './fixture';
import ConsoleFixture from './console-fixture';

export const dynamic = 'force-dynamic';

/**
 * A rendering fixture for the WhatsApp panel, so its layout can be checked at phone and
 * desktop widths without a database, a session or a real club. It renders made-up members
 * only, and it does not exist unless GYMOS_PANEL_FIXTURE=1 is set on the process, which
 * the e2e harness does and nothing else does.
 */
export default async function PanelFixturePage({ searchParams }: { searchParams: Promise<{ lang?: string; theme?: string; view?: string }> }) {
  const params = await searchParams;
  if (process.env.GYMOS_PANEL_FIXTURE !== '1') notFound();
  // `?view=console` draws the member console instead of the WhatsApp panel, so a change to the
  // member list or the member file can be looked at in the Screens workflow at 390 and 1280
  // without a session. The default stays the WhatsApp panel the consent-link spec drives.
  if (params?.view === 'console') return <ConsoleFixture ar={params?.lang !== 'en'} theme={params?.theme === 'light' ? 'pushtorq-light' : 'violet'} />;
  return <PanelFixture ar={params?.lang !== 'en'} theme={params?.theme === 'light' ? 'pushtorq-light' : 'violet'} />;
}
