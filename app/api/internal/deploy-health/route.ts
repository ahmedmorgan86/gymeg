import {checkDeployHealth} from '../../../lib/deploy-health';
import {cronAuthorized} from '../../../lib/cron-auth';
import {reply} from '../../../lib/server-workspace';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

// What this host is serving against the head of main, so "the site is behind" can be read as a
// number instead of inferred from a screenshot. Authorised because it names commits of a private
// repository.
export async function GET(request: Request) {
  if (!await cronAuthorized(request)) return reply({ error: 'forbidden' }, 403);
  const health = await checkDeployHealth();
  return reply(health, 200);
}
