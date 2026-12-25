/**
 * The name a message greets a member by.
 *
 * The record holds the whole name as the club typed it: "أحمد حسن حسن", "أحمد حسن حسن — تجريبي",
 * "عبد الرحمن محمد". Taking the first whitespace-separated word gets the last two wrong - it says
 * "عبد", which is half a name, and it keeps nothing back from a "— تجريبي" suffix, which is a label
 * on a test record and not part of anybody's name. Both reach every consent sentence a club sends
 * (25 December 2026).
 *
 * A compound first name keeps its second word. "نور" and "محمد" are ordinary first names on their
 * own, so only the prefixes that are never a name by themselves are joined.
 */
const COMPOUND = new Set(['عبد', 'أبو', 'ابو', 'أم', 'ام', 'بن', 'ابن']);

export function firstNameOf(name: string | undefined | null): string {
  // A suffix the club wrote after a spaced dash ("— تجريبي", " - demo") is a label, not a name.
  const cleaned = String(name ?? '').replace(/\s+[—–-]\s+.*$/, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length > 1 && COMPOUND.has(parts[0])) return `${parts[0]} ${parts[1]}`;
  return parts[0];
}
