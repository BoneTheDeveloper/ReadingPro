// The admin AI tracking page: how model calls and AI jobs behaved over a time
// window. Built from AiJob and AiCall only, so it never carries user content.
import { z } from "zod";

export const AI_OVERVIEW_WINDOWS = ["24h", "7d", "30d"] as const;
export type AiOverviewWindow = (typeof AI_OVERVIEW_WINDOWS)[number];

export const AiOverviewQuerySchema = z.object({
  window: z.enum(AI_OVERVIEW_WINDOWS).default("7d"),
});

const count = z.number().int().nonnegative();

export const AiOverviewSchema = z.object({
  window: z.enum(AI_OVERVIEW_WINDOWS),
  since: z.string(),
  /** One row per feature and model, busiest first. */
  calls: z.array(
    z.object({
      feature: z.string(),
      model: z.string(),
      calls: count,
      errors: count,
      timeouts: count,
      p50Ms: count,
      p95Ms: count,
      maxMs: count,
      inputTokens: count,
      outputTokens: count,
    }),
  ),
  jobs: z.array(
    z.object({
      kind: z.string(),
      total: count,
      completed: count,
      failed: count,
      open: count,
      refunded: count,
      /** Median time from creation to a finished state, for finished jobs. */
      p50Ms: count.nullable(),
    }),
  ),
  /** Failed jobs grouped by kind and error code, most frequent first. */
  failureReasons: z.array(
    z.object({ kind: z.string(), errorCode: z.string(), count, lastAt: z.string() }),
  ),
  /** Calls per day (UTC), oldest first. */
  daily: z.array(z.object({ day: z.string(), calls: count, errors: count, timeouts: count })),
  recentFailures: z.array(
    z.object({
      id: z.string(),
      kind: z.string(),
      entityId: z.string(),
      attempt: count,
      errorCode: z.string().nullable(),
      errorMessage: z.string().nullable(),
      quotaRefunded: z.boolean(),
      createdAt: z.string(),
      finishedAt: z.string().nullable(),
    }),
  ),
});

export type AiOverview = z.infer<typeof AiOverviewSchema>;
