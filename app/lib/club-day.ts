/** A club day is a Cairo calendar day: `Africa/Cairo` is the only timezone a club can be saved with (see the settings schema in app/lib/backup.ts). Never take a day from `toISOString()`, which is the UTC slice and is a day behind between 00:00 and 02:00 Cairo. */
export const CLUB_TIMEZONE = 'Africa/Cairo';
export function clubDay(at: Date | number | string = new Date(), timezone: string = CLUB_TIMEZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at instanceof Date ? at : new Date(at));
}
