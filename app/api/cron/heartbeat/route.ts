import {readCronRun} from '../../../lib/cron-heartbeat';
import {reply} from '../../../lib/server-workspace';

export const dynamic = 'force-dynamic';

// Public, read-only trace of the scheduled WhatsApp job. It carries timing and
// outcome only, never a secret or club data, and it exists so the VM fallback can
// ask "did the Vercel cron actually run?" instead of assuming it did.
export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get('name') ?? 'whatsapp';
  const name = requested === 'whatsapp' ? requested : null;
  if (!name) return reply({error: 'unknown job'}, 404);
  try {
    const trace = await readCronRun(name);
    if (!trace) return reply({name, found: false, age_seconds: null}, 200);
    return reply({found: true, ...trace}, 200);
  } catch {
    // An unreadable trace must not look like a fresh run.
    return reply({name, found: false, age_seconds: null}, 200);
  }
}
