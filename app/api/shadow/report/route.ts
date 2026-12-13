import { shadowSettings, shadowStats } from '../../../lib/shadow.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Same-instance summary only: a serverless instance is short-lived, so the durable
// record is the shadow_match / shadow_diff log lines. This is the quick look.
export async function GET(request: Request) {
  const settings = shadowSettings();
  if (!settings.enabled) return Response.json({ error: 'shadow traffic is off' }, { status: 404 });
  const key = process.env.SHADOW_REPORT_KEY ?? '';
  if (!key || request.headers.get('x-shadow-key') !== key) return Response.json({ error: 'forbidden' }, { status: 403 });
  return Response.json(shadowStats(settings), { headers: { 'Cache-Control': 'no-store' } });
}
