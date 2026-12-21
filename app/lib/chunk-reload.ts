/**
 * A deploy replaces the served build. A tab that is already open still holds the old build's chunk names,
 * and when it asks for one the new build does not have, the request fails and the route error boundary
 * shows the owner "unexpected loading error". That is not the owner's problem to see or solve: the page
 * can simply load itself once and come back on the new build.
 *
 * The decision is a pure function so it can be tested: reload when the failure is a chunk load, and only
 * if the same tab has not already tried within the last half minute (a broken deploy must not loop).
 */
const CHUNK_FAILURE =
  /Loading chunk|ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unexpected token '<'/i;

/** How long a reload attempt is remembered before another one is allowed. */
export const RETRY_WINDOW_MS = 30_000;

export function isChunkFailure(error: {name?: string; message?: string} | null | undefined): boolean {
  if (!error) return false;
  const text = `${error.name ?? ''} ${error.message ?? ''}`;
  return CHUNK_FAILURE.test(text);
}

export function shouldReload(input: {
  error: {name?: string; message?: string} | null | undefined;
  lastAttemptMs: number | null;
  now: number;
}): boolean {
  if (!isChunkFailure(input.error)) return false;
  if (input.lastAttemptMs === null) return true;
  return input.now - input.lastAttemptMs >= RETRY_WINDOW_MS;
}
