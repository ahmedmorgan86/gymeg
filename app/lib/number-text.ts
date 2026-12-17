// Numbers on an RTL screen must not be reordered by the bidi algorithm: a range like
// "1–13" or a signed change like "+8%" reads backwards when it is dropped into Arabic
// text as plain characters. One derivation here, isolated at the edge by <bdi>.
export function signedPercent(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  return `${sign}${Math.abs(rounded)}%`;
}

export function pageRange(page: number, pageSize: number, total: number): { from: number; to: number } {
  if (total <= 0) return { from: 0, to: 0 };
  const last = Math.max(1, Math.ceil(total / pageSize));
  const safe = Math.min(Math.max(1, page), last);
  return { from: (safe - 1) * pageSize + 1, to: Math.min(safe * pageSize, total) };
}

/**
 * A number must never be separated from its unit by a line break (2026-12-17). Arabic reads wrong when a
 * price ends a line at "500" and the currency opens the next one, and it is the first number a visitor
 * sees. Every number-and-unit pair is joined with a non-breaking space.
 */
const UNIT_PAIR = /(\d[\d,.\u0660-\u0669]*)\s+(ج\.م|ج\.م\.|%|يوم|أيام|شهر|شهور|سنة|سنوات|EGP|LE|month|months|year|years|day|days)(?![\p{L}])/gu;

export function keepUnits(text: string): string {
  return text.replace(UNIT_PAIR, (_match, figure, unit) => figure + '\u00a0' + unit);
}
