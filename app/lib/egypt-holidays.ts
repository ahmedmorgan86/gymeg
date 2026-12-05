// Internal hint only. Nager.Date holidays for Egypt, English names.
// Islamic dates there are calculated, not official (Eid al-Fitr can be missing),
// so never use this to send messages or move billing. Fails soft to [].
export type EgyptHoliday = { date: string; name: string };

export async function egyptHolidays(year: number, fetcher: typeof fetch = fetch): Promise<EgyptHoliday[]> {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return [];
  try {
    const response = await fetcher(`https://date.nager.at/api/v3/PublicHolidays/${year}/EG`, {
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 86400 },
    } as RequestInit);
    if (!response.ok) return [];
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) return [];
    return rows.flatMap((row): EgyptHoliday[] => {
      const item = row as { date?: unknown; name?: unknown; localName?: unknown };
      return typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
        ? [{ date: item.date, name: String(item.name || item.localName || '') }]
        : [];
    });
  } catch {
    return [];
  }
}

export function holidayOn(holidays: EgyptHoliday[], isoDate: string): EgyptHoliday | undefined {
  return holidays.find((holiday) => holiday.date === isoDate);
}
