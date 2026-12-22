import type { AiOverview, AiOverviewWindow } from "@/shared/ai-job/overview";
import {
  selectCallStats,
  selectDailyCalls,
  selectFailureReasons,
  selectJobStats,
  selectRecentFailures,
} from "./ai-job-stats-repository";

const WINDOW_MS: Record<AiOverviewWindow, number> = {
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
  "30d": 30 * 24 * 60 * 60_000,
};

const RECENT_FAILURES_LIMIT = 50;

/** Everything the admin AI tracking page shows for one window, across all users. */
export async function getAiOverview(window: AiOverviewWindow, now = new Date()): Promise<AiOverview> {
  const since = new Date(now.getTime() - WINDOW_MS[window]);
  const [calls, jobs, failureReasons, daily, recentFailures] = await Promise.all([
    selectCallStats(since),
    selectJobStats(since),
    selectFailureReasons(since),
    selectDailyCalls(since),
    selectRecentFailures(since, RECENT_FAILURES_LIMIT),
  ]);
  return {
    window,
    since: since.toISOString(),
    calls,
    jobs,
    failureReasons: failureReasons.map((row) => ({ ...row, lastAt: row.lastAt.toISOString() })),
    daily,
    recentFailures: recentFailures.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      finishedAt: row.finishedAt?.toISOString() ?? null,
    })),
  };
}
