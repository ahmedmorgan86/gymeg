/** A club day is a Cairo calendar day: `Africa/Cairo` is the only timezone a club can be saved with (see the settings schema in app/lib/backup.ts). Never take a day from `toISOString()`, which is the UTC slice and is a day behind between 00:00 and 02:00 Cairo. */
export const CLUB_TIMEZONE = 'Africa/Cairo';
export function clubDay(at: Date | number | string = new Date(), timezone: string = CLUB_TIMEZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at instanceof Date ? at : new Date(at));
}

/** A valid `YYYY-MM-DD` that is not after today on the club's calendar. The transfer-day check
 *  and the transfer day saved on the order use this same rule, so the two backends cannot
 *  disagree about which day "today" is. */
export function isClubDayNotAfterToday(day: string, at: Date = new Date()): boolean {
  // The round trip is what rejects an impossible date: Date.parse('2026-02-30') is finite, so a
  // parse check alone let it through. Same idiom as the day validators in app/lib/domain.ts.
  return /^\d{4}-\d{2}-\d{2}$/.test(day)
    && new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day
    && day <= clubDay(at);
}
