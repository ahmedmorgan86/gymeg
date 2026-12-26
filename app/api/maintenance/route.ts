import {context,reply} from '../../lib/server-workspace';
import {commercialAction} from '../../lib/commercial';
import {CommercialError} from '../../lib/licensing';
import {maintenanceState,resetMaintenanceCache} from '../../lib/maintenance-mode';

export const dynamic = 'force-dynamic';

// The switch's own state, for the settings card. Owner only, and it has to keep answering while the
// site is closed, otherwise the owner cannot see what they left on.
export async function GET() {
  try {
    const ctx = await context();
    if (!ctx) return reply({error: 'auth'}, 401);
    if (ctx.role !== 'owner') return reply({error: 'forbidden'}, 403);
    resetMaintenanceCache();
    const state = await maintenanceState(0);
    return reply({on: state.on, since: state.since ?? null, by: state.by ?? null});
  } catch (e) {
    if (e instanceof CommercialError) return reply({error: e.code}, e.status);
    return reply({error: 'unavailable'}, 503);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await context();
    if (!ctx) return reply({error: 'auth'}, 401);
    if (ctx.role !== 'owner') return reply({error: 'forbidden'}, 403);
    const body = (await request.json().catch(() => ({}))) as {on?: unknown};
    const result = await commercialAction(ctx.user, {action: 'maintenance', on: body.on === true});
    // The reader caches for five seconds; clear this instance's copy so the owner sees the change now.
    resetMaintenanceCache();
    return reply(result);
  } catch (e) {
    if (e instanceof CommercialError) return reply({error: e.code}, e.status);
    return reply({error: 'unavailable'}, 503);
  }
}
