// Aggregates for the admin AI tracking page. Read-only, across all users.
import { pool, type Queryable } from "@/server/lib/db";

export type CallStatsRow = {
  feature: string;
  model: string;
  calls: number;
  errors: number;
  timeouts: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  inputTokens: number;
  outputTokens: number;
};

export async function selectCallStats(since: Date, db: Queryable = pool): Promise<CallStatsRow[]> {
  const { rows } = await db.query<CallStatsRow>(
    `SELECT "feature", "model",
            COUNT(*)::int AS "calls",
            COUNT(*) FILTER (WHERE "status" = 'ERROR')::int AS "errors",
            COUNT(*) FILTER (WHERE "status" = 'TIMEOUT')::int AS "timeouts",
            percentile_cont(0.5) WITHIN GROUP (ORDER BY "latencyMs")::int AS "p50Ms",
            percentile_cont(0.95) WITHIN GROUP (ORDER BY "latencyMs")::int AS "p95Ms",
            MAX("latencyMs")::int AS "maxMs",
            COALESCE(SUM("inputTokens"), 0)::int AS "inputTokens",
            COALESCE(SUM("outputTokens"), 0)::int AS "outputTokens"
       FROM "AiCall"
      WHERE "createdAt" >= $1
      GROUP BY "feature", "model"
      ORDER BY "calls" DESC, "feature", "model"`,
    [since],
  );
  return rows;
}

export type JobStatsRow = {
  kind: string;
  total: number;
  completed: number;
  failed: number;
  open: number;
  refunded: number;
  p50Ms: number | null;
};

export async function selectJobStats(since: Date, db: Queryable = pool): Promise<JobStatsRow[]> {
  const { rows } = await db.query<JobStatsRow>(
    `SELECT "kind",
            COUNT(*)::int AS "total",
            COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS "completed",
            COUNT(*) FILTER (WHERE "status" = 'FAILED')::int AS "failed",
            COUNT(*) FILTER (WHERE "status" IN ('PENDING', 'RUNNING'))::int AS "open",
            COUNT(*) FILTER (WHERE "quotaRefunded")::int AS "refunded",
            (percentile_cont(0.5) WITHIN GROUP (
               ORDER BY EXTRACT(EPOCH FROM ("finishedAt" - "createdAt")) * 1000
             ) FILTER (WHERE "finishedAt" IS NOT NULL))::int AS "p50Ms"
       FROM "AiJob"
      WHERE "createdAt" >= $1
      GROUP BY "kind"
      ORDER BY "kind"`,
    [since],
  );
  return rows;
}

export type FailureReasonRow = { kind: string; errorCode: string; count: number; lastAt: Date };

export async function selectFailureReasons(since: Date, db: Queryable = pool): Promise<FailureReasonRow[]> {
  const { rows } = await db.query<FailureReasonRow>(
    `SELECT "kind", COALESCE("errorCode", 'unknown') AS "errorCode",
            COUNT(*)::int AS "count", MAX("createdAt") AS "lastAt"
       FROM "AiJob"
      WHERE "status" = 'FAILED' AND "createdAt" >= $1
      GROUP BY "kind", COALESCE("errorCode", 'unknown')
      ORDER BY "count" DESC, "lastAt" DESC`,
    [since],
  );
  return rows;
}

export type DailyCallsRow = { day: string; calls: number; errors: number; timeouts: number };

export async function selectDailyCalls(since: Date, db: Queryable = pool): Promise<DailyCallsRow[]> {
  const { rows } = await db.query<DailyCallsRow>(
    `SELECT to_char(date_trunc('day', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "day",
            COUNT(*)::int AS "calls",
            COUNT(*) FILTER (WHERE "status" = 'ERROR')::int AS "errors",
            COUNT(*) FILTER (WHERE "status" = 'TIMEOUT')::int AS "timeouts"
       FROM "AiCall"
      WHERE "createdAt" >= $1
      GROUP BY 1
      ORDER BY 1`,
    [since],
  );
  return rows;
}

export type RecentFailureRow = {
  id: string;
  kind: string;
  entityId: string;
  attempt: number;
  errorCode: string | null;
  errorMessage: string | null;
  quotaRefunded: boolean;
  createdAt: Date;
  finishedAt: Date | null;
};

export async function selectRecentFailures(
  since: Date,
  limit: number,
  db: Queryable = pool,
): Promise<RecentFailureRow[]> {
  const { rows } = await db.query<RecentFailureRow>(
    `SELECT "id", "kind", "entityId", "attempt", "errorCode", "errorMessage",
            "quotaRefunded", "createdAt", "finishedAt"
       FROM "AiJob"
      WHERE "status" = 'FAILED' AND "createdAt" >= $1
      ORDER BY "createdAt" DESC
      LIMIT $2`,
    [since, limit],
  );
  return rows;
}
