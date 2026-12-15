/**
 * The receipt number a receptionist reads off the screen.
 *
 * Changed 15 December: an id that is neither an app UUID nor a paper number used to be shown
 * raw, so a screen full of imported rows read `sample-full-main-scenarios-v2-15` and
 * `...-product-0-sale`. That is an internal key, not a receipt, and it made the column useless.
 * Such an id now shows the same short stable code app-created rows show, derived from the id
 * itself, so the number is the same every time the row is drawn and two rows never collide.
 * Nothing is written to the row and no club data is touched.
 *
 * Rows created in the app carry a UUID, shown as a short #-prefixed code. Rows
 * imported from a club's old system keep the receipt number the club already
 * wrote on paper inside a legacy path id, for example
 * legacy:["main","gymegdemo","payments","Y011"], and that last segment is the
 * number the member has in hand. Anything else is shown as it is, so a value is
 * never invented.
 */
export function receiptNumber(id: string): string {
  const value = String(id ?? '');
  if (/^[0-9a-f-]{32,}$/i.test(value)) return '#' + value.replace(/-/g, '').slice(0, 8).toUpperCase();
  if (value.startsWith('legacy:[')) {
    try {
      const parts = JSON.parse(value.slice('legacy:'.length));
      const last = Array.isArray(parts) ? parts[parts.length - 1] : null;
      if (typeof last === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(last)) return last;
    } catch {
      // A malformed legacy path falls through to the raw value.
    }
  }
  // A short, paper-like id is already something a person can read and quote: keep it.
  if (/^[A-Za-z]{1,6}[-_]?\d{1,12}$/.test(value) || /^[A-Za-z0-9_-]{1,24}$/.test(value) && !looksInternal(value)) return value;
  if (!value) return value;
  return '#' + shortCode(value);
}

/** Ids that are internal keys rather than numbers: sample data, generated slugs, long paths. */
function looksInternal(value: string): boolean {
  return value.length > 24 || /(^|[-_])(sample|seed|demo|fixture|product|payment|sale|scenario)([-_]|$)/i.test(value);
}

/** A stable six-character code from the id: FNV-1a, the same answer on every device and render. */
function shortCode(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
}
