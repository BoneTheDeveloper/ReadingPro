import type { VocabularyStats, VocabularyStatsQuery } from "@/shared/vocabulary/stats-schema";
import { loadStudyUser } from "../review/study-day";
import { toStatusCounts } from "../status-counts";
import { countVocabularyItemsByStatus } from "./vocabulary-item-repository";
import { listAddedDays, listReviewDays } from "./vocabulary-stats-repository";
import { toSeries } from "./vocabulary-stats-series";

/** Everything the statistics page shows, in the user's local days. */
export async function getVocabularyStatsForUser(
  userId: string,
  query: VocabularyStatsQuery,
  now = new Date(),
): Promise<VocabularyStats> {
  const { timezone } = await loadStudyUser(userId);
  const [reviewDays, addedDays, byStatus] = await Promise.all([
    listReviewDays(userId, timezone),
    listAddedDays(userId, timezone),
    countVocabularyItemsByStatus(userId),
  ]);

  // en-CA writes dates as YYYY-MM-DD.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(now);
  const added = new Map(addedDays.map((day) => [day.date, day.count]));
  const reviews = new Map(reviewDays.map((day) => [day.date, day.count]));
  const todays = reviewDays.find((day) => day.date === today);
  const thisYear = Number(today.slice(0, 4));
  const firstYear = Math.min(thisYear, Number(reviewDays[0]?.date.slice(0, 4) ?? thisYear));
  const year = Math.min(thisYear, Math.max(firstYear, query.year ?? thisYear));

  return {
    today: {
      date: today,
      reviewed: todays?.count ?? 0,
      studyMs: todays?.studyMs ?? 0,
      correctRate: todays ? todays.correct / todays.count : null,
      added: added.get(today) ?? 0,
    },
    added: toSeries(added, today, query.added),
    reviews: toSeries(reviews, today, query.reviews),
    calendar: {
      year,
      firstYear,
      days: reviewDays
        .filter((day) => day.date.startsWith(`${year}-`))
        .map(({ date, count }) => ({ date, count })),
    },
    counts: {
      ...toStatusCounts(byStatus),
      suspended: byStatus.reduce((sum, row) => sum + row.suspended, 0),
    },
  };
}
