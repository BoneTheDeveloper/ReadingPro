const two = (value: number) => String(value).padStart(2, "0");

export type CalendarDay = { date: string; count: number; future: boolean } | null;

/**
 * Every day of the year in order, with nulls in front so a seven-row grid starts
 * each column on a Monday. Dates are "YYYY-MM-DD".
 */
export function calendarDays(
  year: number,
  days: Array<{ date: string; count: number }>,
  today: string,
): CalendarDay[] {
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const lead = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
  const cells: CalendarDay[] = Array.from({ length: lead }, () => null);
  for (let at = Date.UTC(year, 0, 1); at < Date.UTC(year + 1, 0, 1); at += 86_400_000) {
    const day = new Date(at);
    const date = `${year}-${two(day.getUTCMonth() + 1)}-${two(day.getUTCDate())}`;
    cells.push({ date, count: counts.get(date) ?? 0, future: date > today });
  }
  return cells;
}

/** 0 (none) to 4, by how many cards were answered that day. */
export const calendarLevel = (count: number) =>
  count === 0 ? 0 : count < 20 ? 1 : count < 35 ? 2 : count < 50 ? 3 : 4;
