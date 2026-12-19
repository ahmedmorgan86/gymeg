import { withShadow } from '../../lib/shadow-route.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Stamped per deployment so an open tab can tell when a newer build is live. The value is the
// one baked into this artefact at build time, not whatever the host's environment says now.
import {BUILD_SHA} from '../../lib/build-stamp.ts';
const build = BUILD_SHA;

// Read-only, so it is one of the routes shadow traffic may run twice.
export const GET = withShadow(async () =>
  Response.json({ build }, { headers: { 'Cache-Control': 'no-store' } }));
