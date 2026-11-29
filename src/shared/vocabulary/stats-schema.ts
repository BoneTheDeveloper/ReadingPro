import { z } from "zod";

const StatsPeriodSchema = z.enum(["m1", "m3", "y1"]);

export type StatsPeriod = z.infer<typeof StatsPeriodSchema>;

export const VocabularyStatsQuerySchema = z.object({
  added: StatsPeriodSchema.default("m1"),
  reviews: StatsPeriodSchema.default("m1"),
  year: z.coerce.number().int().min(2000).max(9999).optional(),
});

export type VocabularyStatsQuery = z.infer<typeof VocabularyStatsQuerySchema>;

const count = z.number().int().nonnegative();

/** `start` and `date` are local calendar dates, "YYYY-MM-DD". */
const StatsSeriesSchema = z.object({
  buckets: z.array(z.object({ start: z.string(), count })),
  total: count,
});

export type StatsSeries = z.infer<typeof StatsSeriesSchema>;

export const VocabularyStatsSchema = z.object({
  today: z.object({
    date: z.string(),
    reviewed: count,
    studyMs: count,
    /** Share of today's ratings that were not "again"; null without ratings. */
    correctRate: z.number().min(0).max(1).nullable(),
    added: count,
  }),
  added: StatsSeriesSchema,
  reviews: StatsSeriesSchema,
  calendar: z.object({
    year: z.number().int(),
    firstYear: z.number().int(),
    /** Only the days with at least one rating. */
    days: z.array(z.object({ date: z.string(), count })),
  }),
  /** Suspended words are counted on their own, not under their status. */
  counts: z.object({
    new: count,
    learning: count,
    review: count,
    relearning: count,
    suspended: count,
  }),
});

export type VocabularyStats = z.infer<typeof VocabularyStatsSchema>;
