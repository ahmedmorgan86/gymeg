import { notFound } from 'next/navigation';
import PanelFixture from './fixture';

export const dynamic = 'force-dynamic';

/**
 * A rendering fixture for the WhatsApp panel, so its layout can be checked at phone and
 * desktop widths without a database, a session or a real club. It renders made-up members
 * only, and it does not exist unless GYMOS_PANEL_FIXTURE=1 is set on the process, which
 * the e2e harness does and nothing else does.
 */
export default async function PanelFixturePage({ searchParams }: { searchParams: Promise<{ lang?: string; theme?: string }> }) {
  const params = await searchParams;
  if (process.env.GYMOS_PANEL_FIXTURE !== '1') notFound();
  return <PanelFixture ar={params?.lang !== 'en'} theme={params?.theme === 'light' ? 'pushtorq-light' : 'violet'} />;
}
