/* Local calendar dates as "YYYY-MM-DD"; arithmetic is done in UTC so no clock
   change can shift a day. */
import type { StatsPeriod, StatsSeries } from "@/shared/vocabulary/stats-schema";

export type DayCounts = Map<string, number>;

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

function addDays(day: string, days: number): string {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + days);
  return toDay(date);
}

/** Inclusive [first, last] days of each bar, oldest first, ending today. */
function ranges(today: string, period: StatsPeriod): [string, string][] {
  if (period === "m1") {
    return Array.from({ length: 30 }, (_, i) => {
      const day = addDays(today, i - 29);
      return [day, day];
    });
  }
  if (period === "m3") {
    return Array.from({ length: 13 }, (_, i) => {
      const last = addDays(today, (i - 12) * 7);
      return [addDays(last, -6), last];
    });
  }
  const now = toDate(today);
  return Array.from({ length: 12 }, (_, i) => {
    const month = (offset: number, day: number) =>
      toDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, day)));
    return [month(i - 11, 1), month(i - 10, 0)];
  });
}

export function toSeries(counts: DayCounts, today: string, period: StatsPeriod): StatsSeries {
  const buckets = ranges(today, period).map(([first, last]) => {
    let count = 0;
    for (let day = first; day <= last; day = addDays(day, 1)) count += counts.get(day) ?? 0;
    return { start: first, count };
  });
  return { buckets, total: buckets.reduce((sum, bucket) => sum + bucket.count, 0) };
}
