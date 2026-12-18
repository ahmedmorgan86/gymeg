// One cursor shape for every list that pages by keyset: the row's own timestamp and its id.
//
// A list ordered newest-first cannot be paged by page number on a table that keeps growing:
// OFFSET makes the database walk and throw away every row above the page, so the deeper the
// page the slower it gets, and a row written between two requests shifts every page after it.
// The cursor names the last row the reader has seen, and the next page reads the rows after it.
//
// Two rows can share a timestamp (a bulk import, two messages in the same second), so the id
// is part of the key: it breaks the tie, and a page never repeats a row or skips one.

export type KeysetCursor = { at: Date; id: string };

/** `<timestamp ISO>|<id>`, as it travels in a URL. Anything else is refused, never guessed at. */
export function parseKeysetCursor(value: unknown): KeysetCursor | null {
  if (typeof value !== 'string' || !value || value.length > 200) return null;
  const bar = value.lastIndexOf('|');
  if (bar <= 0) return null;
  const at = new Date(value.slice(0, bar));
  const id = value.slice(bar + 1);
  if (!Number.isFinite(at.getTime()) || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) return null;
  return { at, id };
}

/** The cursor for a row: its own timestamp and id. */
export function formatKeysetCursor(row: { at: Date | string; id: string }): string {
  const at = row.at instanceof Date ? row.at : new Date(row.at);
  return `${at.toISOString()}|${row.id}`;
}
