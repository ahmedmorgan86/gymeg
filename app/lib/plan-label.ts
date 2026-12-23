/**
 * The branch count a published plan allows, for the sentence that reads "N branches".
 *
 * The subscription screen read `plan.limits.branches` straight from the row. A plan saved without
 * limits (a NULL jsonb column, which the table allows) made that expression throw, and a render
 * error takes the whole /clubs screen down with it - the crash reported on 21 December. The count
 * is now read through this one function, so a missing or malformed value shows 0 branches instead
 * of crashing the page. It is a label, not a permission: the server's own limit check is unchanged.
 */
export function planBranches(plan: {limits?: {branches?: unknown} | null} | null | undefined): number {
  const value = plan?.limits?.branches;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * A published plan's Arabic name, for the screens and messages that read Arabic.
 *
 * The pricing page draws his kit's names (الأساسية / القياسية / الاحترافية); the catalogue stores one
 * name per plan, in Latin. Every other Arabic surface reads the name through here instead of printing
 * the stored one, so the assistant, the subscription screen and the ending-licence message say what the
 * page beside them says. An agreement that is not one of the three published plans keeps its own name.
 */
export function planArabicName(id?: string | null, name?: string | null): string {
  const key = String(id ?? '').trim().toLowerCase();
  const stored = String(name ?? '').trim();
  if (key === 'basic' || /^basic$/i.test(stored)) return 'الأساسية';
  if (key === 'standard' || /^standard$/i.test(stored)) return 'القياسية';
  if (key === 'pro' || /^pro$/i.test(stored)) return 'الاحترافية';
  return stored;
}

/** The name for the language of the screen: the Arabic one in Arabic, the stored one otherwise. */
export function planNameFor(ar: boolean, id?: string | null, name?: string | null): string {
  return ar ? planArabicName(id, name) : String(name ?? '').trim();
}
