/**
 * One load per photo, shared by every request that asks for it at the same moment.
 *
 * Measured on the live console, 23 December 2026: opening one section issued four requests for the
 * same member photo (id=sample) and the slowest took 6,494 ms, with another at 5,697 ms. The route
 * answers with `private, max-age=300` and an ETag, so a browser with its cache on asks once - but a
 * browser with the cache disabled, a hard reload, or four components mounting together still send
 * four, and each one re-read the row and re-encoded the image.
 *
 * This does not change what is sent: same bytes, same headers, same image quality. It only stops
 * identical work from being done more than once inside one process.
 */
export type Served = {data: Uint8Array; type: string};

const TTL_MS = 60_000;
const MAX_ENTRIES = 500;
const entries = new Map<string, {at: number; value: Promise<Served | null>}>();

export function coalescePhoto(key: string, load: () => Promise<Served | null>): Promise<Served | null> {
  const now = Date.now();
  const hit = entries.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.value;
  const value = load().catch((error) => {
    entries.delete(key);
    throw error;
  });
  entries.set(key, {at: now, value});
  if (entries.size > MAX_ENTRIES) {
    for (const [stale, entry] of entries) if (now - entry.at >= TTL_MS) entries.delete(stale);
  }
  return value;
}

/** Tests only: forget everything held. */
export function clearPhotoCoalesce() {
  entries.clear();
}
