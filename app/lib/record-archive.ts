// Moving old visits and invoices out of the live workspace.
//
// A club's whole workspace is one payload, and visits and invoices are the two
// collections that grow without bound: a 500-member club reaches the visit cap
// in about twenty months, and once the cap is hit the gate refuses to record
// attendance. Archiving keeps the live collections small by moving rows that can
// no longer change anything to a second table, keyed by owner, and restore puts
// them back exactly where they were.
//
// The selection rules are deliberately narrow. A row is only ever moved when it
// cannot change a balance, a quota, an open visit, or a gate decision:
//   visits   - closed, older than the cutoff, and not inside a membership period
//              that is still running for that member.
//   invoices - older than the cutoff, and either voided or fully settled by
//              payments that are still live, and not the charge behind a class.
// Anything else stays live, and the report says how many were held back and why.
import type {GymState, Visit} from './domain.ts';
import type {Invoice} from './extensions.ts';

export type ArchiveCollection = 'visits' | 'invoices';
export const ARCHIVE_COLLECTIONS: ArchiveCollection[] = ['visits', 'invoices'];

export type ArchiveReport = {
  owner: string;
  collection: ArchiveCollection;
  before: string;
  scanned: number;
  selected: number;
  moved: number;
  heldBack: number;
  applied: boolean;
};

/** A visit still has an open session when any session has no exit and the visit itself has no exit. */
export function visitIsClosed(v: Visit): boolean {
  if (v.leftAt) return true;
  const sessions = v.sessions ?? [];
  return sessions.length > 0 && sessions.every((s) => Boolean(s.leftAt));
}

/** The money still owed on an invoice, from the payments that are still live. */
export function invoiceOutstanding(i: Invoice, livePayment: (id: string) => boolean): number {
  const paid = (i.allocations ?? []).reduce(
    (total, a) => (livePayment(a.payment) ? total + (Number(a.minor) || 0) : total),
    0
  );
  return Math.max(0, i.total - paid);
}

export type ArchiveSelection = {ids: string[]; heldBack: number};

/** Which rows of one collection may leave the live workspace, oldest first. */
export function archiveCandidates(
  state: Pick<GymState, 'visits' | 'invoices' | 'payments' | 'members' | 'classes'>,
  collection: ArchiveCollection,
  before: string,
  today: string,
  limit = 5000
): ArchiveSelection {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(before) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) {
    throw new Error('archive: cutoff and today must be YYYY-MM-DD');
  }
  if (collection === 'visits') {
    const periodsByMember = new Map<string, Array<{ start: string; end: string }>>();
    for (const member of state.members ?? []) {
      const periods = (member.membershipPeriods ?? []).map((p) => ({ start: p.start, end: p.end }));
      if (periods.length) periodsByMember.set(member.id, periods);
    }
    const insideRunningPeriod = (v: Visit) =>
      (periodsByMember.get(v.member) ?? []).some((p) => p.start <= v.day && v.day <= p.end && p.end >= today);
    const eligible = (state.visits ?? []).filter(
      (v) => v.day < before && visitIsClosed(v) && !insideRunningPeriod(v)
    );
    const ids = eligible
      .slice()
      .sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id))
      .slice(0, Math.max(0, limit))
      .map((v) => v.id);
    return { ids, heldBack: (state.visits ?? []).length - ids.length };
  }

  const livePayments = new Set((state.payments ?? []).filter((p) => !p.voided).map((p) => p.id));
  const chargedByClass = new Set<string>();
  for (const gymClass of state.classes ?? []) for (const charge of gymClass.charges ?? []) chargedByClass.add(charge.invoice);
  const eligible = (state.invoices ?? []).filter((i) => {
    if (i.due >= before) return false;
    if (chargedByClass.has(i.id)) return false;
    if (i.voided) return true;
    return invoiceOutstanding(i, (id) => livePayments.has(id)) === 0;
  });
  const ids = eligible
    .slice()
    .sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, limit))
    .map((i) => i.id);
  return { ids, heldBack: (state.invoices ?? []).length - ids.length };
}

/** Remove the named rows from the live collection, keeping their order for restore. */
export function splitRecords<T extends { id: string }>(rows: T[], ids: string[]): { keep: T[]; moved: T[] } {
  const drop = new Set(ids);
  const keep: T[] = [];
  const moved: T[] = [];
  for (const row of rows) (drop.has(row.id) ? moved : keep).push(row);
  return { keep, moved };
}

/** Put archived rows back where the day order says they belong, never duplicating an id. */
export function mergeRecords<T extends { id: string }>(
  rows: T[],
  moved: T[],
  day: (row: T) => string
): T[] {
  const seen = new Set(rows.map((r) => r.id));
  const merged = rows.concat(moved.filter((r) => !seen.has(r.id)));
  return merged.sort((a, b) => day(a).localeCompare(day(b)) || a.id.localeCompare(b.id));
}

const dayColumn = (collection: ArchiveCollection) => (collection === 'visits' ? 'day' : 'due');

/**
 * Move one owner's eligible rows between gym_entities and gym_record_archive.
 * Runs in one transaction with the owner set, so a failure moves nothing.
 */
export async function archiveOwnerRecords(
  owner: string,
  collection: ArchiveCollection,
  options: { before: string; today: string; limit?: number; apply?: boolean; state: Pick<GymState, 'visits' | 'invoices' | 'payments' | 'members' | 'classes'> }
): Promise<ArchiveReport> {
  const { ids, heldBack } = archiveCandidates(options.state, collection, options.before, options.today, options.limit ?? 5000);
  const scanned = collection === 'visits' ? (options.state.visits ?? []).length : (options.state.invoices ?? []).length;
  const report: ArchiveReport = {
    owner,
    collection,
    before: options.before,
    scanned,
    selected: ids.length,
    moved: 0,
    heldBack,
    applied: Boolean(options.apply),
  };
  if (!ids.length || !options.apply) return report;
  const { getPool } = await import('./database.ts');
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.gym_owner',$1,true)", [owner]);
    const inserted = await client.query(
      `INSERT INTO gymos.gym_record_archive(owner_id,collection,record_id,day,branch,payload)
       SELECT owner_id,$2,entity_id,coalesce(payload->>$3,''),coalesce(branch,''),payload
       FROM gymos.gym_entities
       WHERE owner_id=$1 AND collection=$2 AND entity_id = ANY($4::text[])
       ON CONFLICT (owner_id,collection,record_id) DO NOTHING`,
      [owner, collection, dayColumn(collection), ids]
    );
    const deleted = await client.query(
      'DELETE FROM gymos.gym_entities WHERE owner_id=$1 AND collection=$2 AND entity_id = ANY($3::text[])',
      [owner, collection, ids]
    );
    await client.query("UPDATE gymos.gym_states SET revision=revision+1, updated_at=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"') WHERE user_id=$1", [owner]);
    await client.query('COMMIT');
    report.moved = Math.min(inserted.rowCount ?? 0, deleted.rowCount ?? 0);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  return report;
}

/** Archived rows for one owner, oldest first. */
export async function archivedRecords<T = Record<string, unknown>>(
  owner: string,
  collection: ArchiveCollection,
  options: { member?: string; limit?: number } = {}
): Promise<T[]> {
  const { getPool } = await import('./database.ts');
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.gym_owner',$1,true)", [owner]);
    const limit = Math.max(1, Math.min(20000, Math.floor(options.limit ?? 5000)));
    const rows = options.member
      ? await client.query(
          'SELECT payload FROM gymos.gym_record_archive WHERE owner_id=$1 AND collection=$2 AND payload->>\'member\'=$3 ORDER BY day,record_id LIMIT $4',
          [owner, collection, options.member, limit]
        )
      : await client.query(
          'SELECT payload FROM gymos.gym_record_archive WHERE owner_id=$1 AND collection=$2 ORDER BY day,record_id LIMIT $3',
          [owner, collection, limit]
        );
    await client.query('COMMIT');
    return rows.rows.map((r) => (r as { payload: T }).payload);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Move archived rows back into the live workspace. Nothing is lost if this is never called. */
export async function restoreOwnerRecords(
  owner: string,
  collection: ArchiveCollection,
  ids: string[]
): Promise<number> {
  if (!ids.length) return 0;
  const { getPool } = await import('./database.ts');
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.gym_owner',$1,true)", [owner]);
    const restored = await client.query(
      `INSERT INTO gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload)
       SELECT $1,$2,record_id,
         coalesce((SELECT max(position)+1 FROM gymos.gym_entities WHERE owner_id=$1 AND collection=$2),0) + (row_number() over (order by day,record_id)) - 1,
         branch,payload
       FROM gymos.gym_record_archive
       WHERE owner_id=$1 AND collection=$2 AND record_id = ANY($3::text[])
       ON CONFLICT (owner_id,collection,entity_id) DO NOTHING`,
      [owner, collection, ids]
    );
    await client.query(
      'DELETE FROM gymos.gym_record_archive WHERE owner_id=$1 AND collection=$2 AND record_id = ANY($3::text[])',
      [owner, collection, ids]
    );
    await client.query("UPDATE gymos.gym_states SET revision=revision+1, updated_at=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"') WHERE user_id=$1", [owner]);
    await client.query('COMMIT');
    return restored.rowCount ?? 0;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * The member's own history must not shrink when old rows are archived, so the
 * portal reads the live collection and the archive and merges them. A database
 * without the archive table (a deploy that lands before its migration) simply
 * gets the live rows, never an error page.
 */
export async function withArchivedMemberHistory<T extends GymState>(owner: string, member: string, state: T): Promise<T> {
  try {
    const visits = await archivedRecords<Visit>(owner, 'visits', { member, limit: 5000 });
    const invoices = await archivedRecords<Invoice>(owner, 'invoices', { member, limit: 5000 });
    if (!visits.length && !invoices.length) return state;
    return {
      ...state,
      visits: visits.length ? mergeRecords(state.visits ?? [], visits, (v) => v.day) : state.visits,
      invoices: invoices.length ? mergeRecords(state.invoices ?? [], invoices, (i) => i.due) : state.invoices,
    };
  } catch {
    return state;
  }
}
