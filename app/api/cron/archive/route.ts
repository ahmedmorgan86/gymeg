import {readEntitySpace} from '../../../lib/entity-store';
import {reply} from '../../../lib/server-workspace';
import {ARCHIVE_COLLECTIONS, archiveOwnerRecords, type ArchiveCollection, type ArchiveReport} from '../../../lib/record-archive';
import {timingSafeEqual} from 'node:crypto';

export const maxDuration = 300;

// Nightly move of old visits and invoices out of the live workspace, one named
// owner per call. Dry run unless apply=1, because the caller should see the
// counts before anything moves. Nothing is deleted: rows land in
// gymos.gym_record_archive and come back with the same ids.
function secretEquals(presented: string, expected: string) {
  const a = Buffer.from(presented);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function isoDay(value: string | null): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export async function GET(request: Request) {
  const presented = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  const secret = process.env.CRON_SECRET;
  if (!secret || !presented || !secretEquals(presented, secret)) return reply({error: 'forbidden'}, 403);

  const url = new URL(request.url);
  const owners = url.searchParams.getAll('owner').filter((id) => /^[^\s]{1,120}$/.test(id));
  if (!owners.length) return reply({error: 'name at least one owner'}, 400);
  const before = isoDay(url.searchParams.get('before'));
  const today = isoDay(url.searchParams.get('today')) ?? new Date().toISOString().slice(0, 10);
  if (!before) return reply({error: 'before must be YYYY-MM-DD'}, 400);
  if (before >= today) return reply({error: 'before must be in the past'}, 400);
  const apply = url.searchParams.get('apply') === '1';
  const limit = Math.max(1, Math.min(20000, Number(url.searchParams.get('limit') ?? 5000) || 5000));
  const requested = url.searchParams.getAll('collection');
  const collections: ArchiveCollection[] = requested.length
    ? ARCHIVE_COLLECTIONS.filter((c) => requested.includes(c))
    : ARCHIVE_COLLECTIONS;
  if (!collections.length) return reply({error: 'unknown collection'}, 400);

  const reports: ArchiveReport[] = [];
  const failures: Array<{ owner: string; error: string }> = [];
  for (const owner of owners) {
    try {
      const { state } = await readEntitySpace(owner);
      for (const collection of collections) {
        reports.push(await archiveOwnerRecords(owner, collection, { before, today, limit, apply, state }));
      }
    } catch (error) {
      // One club failing must not stop the others, and the failure is named in the reply.
      failures.push({ owner, error: error instanceof Error ? error.message.slice(0, 200) : 'failed' });
    }
  }
  return reply({ apply, before, today, reports, failures }, 200);
}
