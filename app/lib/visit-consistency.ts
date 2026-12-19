/**
 * Visit consistency: the 12-week grid the member app draws, the two numbers beside
 * it (visits this month, current streak), and the smaller strip reception sees on
 * the member card so a member who is drifting is visible before the renewal call.
 *
 * Everything here is derived from the visits a member already has; there is no new
 * table and no extra read. Days are club-local `YYYY-MM-DD` strings (the same
 * `visit.day` the attendance screen counts), so a visit at 00:30 Cairo time belongs
 * to that Cairo day and not to the UTC one before it.
 *
 * Streak rule, stated once and tested: a week counts when it holds at least one
 * visit day. The streak walks back from the current week, but a week that has not
 * finished yet cannot break it, so the current week only counts when it already has
 * a visit and is otherwise skipped instead of ending the run.
 */
// Same contract as domain.addDays/days, kept local so this module imports nothing:
// it is pure date arithmetic on club-local day strings and can be unit-tested on
// its own (tests/visit-consistency.test.mjs) without the app's module graph.
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(day + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const days = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / 86400000);

export type ConsistencyGrid = {
  /** The club-local day the grid is drawn for. */
  today: string;
  /** Oldest week first; each week runs Monday to Sunday. */
  weeks: {start: string; days: boolean[]}[];
  /** Distinct visit days inside the calendar month of `today`. */
  visitsThisMonth: number;
  /** Consecutive weeks with a visit, ending this week or the last finished one. */
  streakWeeks: number;
  /** Most recent visit day, or null when the member has never visited. */
  lastVisitDay: string | null;
  /** Days since the last visit, or null when the member has never visited. */
  gapDays: number | null;
};

export type ConsistencyStrip = {
  weeks: boolean[];
  state: 'none' | 'drifting' | 'steady';
  gapDays: number | null;
  recent: number;
  previous: number;
};

const DAY = /^\d{4}-\d\d-\d\d$/;
const MAX_STREAK_WEEKS = 520; // ten years: a ceiling, never a real answer

/** 0 = Sunday … 6 = Saturday, read in UTC noon so no timezone can shift the day. */
const weekday = (day: string) => new Date(day + 'T12:00:00Z').getUTCDay();
/** Monday of the week that holds `day`. */
export const mondayOf = (day: string) => addDays(day, -((weekday(day) + 6) % 7));

/** The distinct visit days of a member, from visits that may repeat within a day. */
export function visitDays(visits: {day?: string; at?: string}[]): string[] {
  const seen = new Set<string>();
  for (const visit of visits) {
    const day = typeof visit.day === 'string' ? visit.day : '';
    if (DAY.test(day)) seen.add(day);
  }
  return [...seen].sort();
}

function weekDays(start: string) {
  return [0, 1, 2, 3, 4, 5, 6].map((offset) => addDays(start, offset));
}

export function visitConsistency(days_: string[], today: string, weeks = 12): ConsistencyGrid {
  if (!DAY.test(today)) throw new RangeError('invalid-today');
  const count = Math.max(1, Math.min(52, Math.trunc(weeks)));
  const visited = new Set(days_.filter((day) => DAY.test(day)));
  const firstMonday = addDays(mondayOf(today), -7 * (count - 1));
  const grid = Array.from({ length: count }, (_, index) => {
    const start = addDays(firstMonday, 7 * index);
    return { start, days: weekDays(start).map((day) => visited.has(day)) };
  });
  const hasWeek = (start: string) => weekDays(start).some((day) => visited.has(day));
  let cursor = mondayOf(today);
  if (!hasWeek(cursor)) cursor = addDays(cursor, -7);
  let streakWeeks = 0;
  while (streakWeeks < MAX_STREAK_WEEKS && hasWeek(cursor)) {
    streakWeeks += 1;
    cursor = addDays(cursor, -7);
  }
  const month = today.slice(0, 7);
  const lastVisitDay = [...visited].filter((day) => day <= today).sort().at(-1) ?? null;
  return {
    today,
    weeks: grid,
    visitsThisMonth: [...visited].filter((day) => day.startsWith(month) && day <= today).length,
    streakWeeks,
    lastVisitDay,
    gapDays: lastVisitDay ? days(lastVisitDay, today) : null,
  };
}

/**
 * The reception strip: the last `weeks` weeks as filled or empty, and one state.
 * "Drifting" is deliberately conservative: a fortnight without a visit, or half the
 * visits of the four weeks before, so the strip points at a member worth a call and
 * not at someone on holiday for a week.
 */
export function consistencyStrip(days_: string[], today: string, weeks = 8): ConsistencyStrip {
  const grid = visitConsistency(days_, today, weeks);
  const visited = new Set(days_.filter((day) => DAY.test(day) && day <= today));
  const inWindow = (from: number, to: number) => {
    let n = 0;
    for (const day of visited) {
      const ago = days(day, today);
      if (ago >= from && ago < to) n += 1;
    }
    return n;
  };
  const recent = inWindow(0, 28);
  const previous = inWindow(28, 56);
  const gapDays = grid.gapDays;
  const state: ConsistencyStrip['state'] =
    grid.lastVisitDay === null
      ? 'none'
      : (gapDays ?? 0) >= 14 || (previous >= 4 && recent * 2 < previous)
        ? 'drifting'
        : 'steady';
  return { weeks: grid.weeks.map((week) => week.days.some(Boolean)), state, gapDays, recent, previous };
}
