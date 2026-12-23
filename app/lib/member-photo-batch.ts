/**
 * One request for a list of member photos.
 *
 * Measured on the live console, 23 December 2026: six members meant six requests to
 * /api/member-photo, the slowest 6,494 ms, and the section waited on all of them. Every photo in a
 * list is asked for at the same moment, so this collects the ids that arrive in the same tick into
 * one call to /api/member-photos and hands each caller its own answer.
 *
 * The single endpoint stays for anything that needs one photo (the profile dialog opened on its own,
 * a delta that replaces one row). A missing id, another club's member or a hidden branch simply has
 * no entry in the answer, so the caller falls back to the URL it already had.
 */
type Waiter = (value: string | undefined) => void;
const cache = new Map<string, string>();
const pending = new Map<string, {tenant: string; waiters: Waiter[]}>();
let scheduled = false;

const keyOf = (tenant: string, id: string) => tenant + '|' + id;

async function flush() {
  scheduled = false;
  const batch = [...pending.entries()];
  pending.clear();
  const byTenant = new Map<string, string[]>();
  for (const [key, entry] of batch) {
    const id = key.slice(entry.tenant.length + 1);
    const ids = byTenant.get(entry.tenant) ?? [];
    ids.push(id);
    byTenant.set(entry.tenant, ids);
  }
  for (const [tenant, ids] of byTenant) {
    let photos: Record<string, string> = {};
    try {
      const response = await fetch(
        '/api/member-photos?owner=' + encodeURIComponent(tenant) + '&ids=' + encodeURIComponent(ids.join(',')),
        {credentials: 'same-origin'},
      );
      if (response.ok) {
        const body = await response.json().catch(() => null);
        if (body && typeof body.photos === 'object' && body.photos) photos = body.photos as Record<string, string>;
      }
    } catch {
      photos = {};
    }
    for (const id of ids) if (photos[id]) cache.set(keyOf(tenant, id), photos[id]);
    for (const [key, entry] of batch) {
      if (entry.tenant !== tenant) continue;
      const id = key.slice(tenant.length + 1);
      for (const waiter of entry.waiters) waiter(photos[id]);
    }
  }
}

/** The photo for one member, from the batch that goes out in this tick. */
export function memberPhotoBatched(tenant: string, id: string): Promise<string | undefined> {
  const hit = cache.get(keyOf(tenant, id));
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    const key = keyOf(tenant, id);
    const entry = pending.get(key) ?? {tenant, waiters: []};
    entry.waiters.push(resolve);
    pending.set(key, entry);
    if (!scheduled) {
      scheduled = true;
      setTimeout(() => void flush(), 0);
    }
  });
}

/** Tests only. */
export function clearMemberPhotoBatch() {
  cache.clear();
  pending.clear();
  scheduled = false;
}
