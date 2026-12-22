import { withShadow } from '../../lib/shadow-route.ts';
import { servedBuild } from '../../lib/served-build.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Stamped per deployment so an open tab can tell when a newer build is live. The expression lives
// in lib/served-build because the root layout stamps the document with the same value, and a guard
// that compares two builds is only worth anything while both come from the same place.
export const GET = withShadow(async () =>
  Response.json({ build: servedBuild() }, { headers: { 'Cache-Control': 'no-store' } }));
