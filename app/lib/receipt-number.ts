/**
 * The receipt number a receptionist reads off the screen.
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
  return value;
}
