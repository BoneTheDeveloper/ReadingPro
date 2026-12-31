import { pool, type Queryable } from "@/server/lib/db";
import type { MeteredFeature } from "@/shared/plan/plans";
import type { AiErrorInfo } from "./ai-job-errors";

export type AiJobKind = "PASSAGE" | "ARTIFACT" | "QUIZ";
export type AiJobStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";

export type AiJobRow = {
  id: string;
  kind: AiJobKind;
  entityId: string;
  userId: string;
  status: AiJobStatus;
  attempt: number;
  errorCode: string | null;
  quotaFeature: MeteredFeature | null;
  quotaRefunded: boolean;
};

const JOB_COLUMNS = `"id", "kind", "entityId", "userId", "status", "attempt", "errorCode", "quotaFeature", "quotaRefunded"`;

export async function insertAiJob(
  args: { kind: AiJobKind; entityId: string; userId: string; quotaFeature: MeteredFeature | null },
  db: Queryable = pool,
): Promise<AiJobRow> {
  // Each run of the same entity is the next attempt.
  const { rows } = await db.query<AiJobRow>(
    `INSERT INTO "AiJob" ("kind", "entityId", "userId", "quotaFeature", "attempt")
     VALUES ($1, $2, $3, $4,
             (SELECT COUNT(*)::int + 1 FROM "AiJob" WHERE "entityId" = $2))
     RETURNING ${JOB_COLUMNS}`,
    [args.kind, args.entityId, args.userId, args.quotaFeature],
  );
  return rows[0];
}

/** A step started (or retried); the first start sets `startedAt`. */
export async function markAiJobRunning(id: string, db: Queryable = pool): Promise<void> {
  await db.query(
    `UPDATE "AiJob" SET "status" = 'RUNNING', "startedAt" = COALESCE("startedAt", CURRENT_TIMESTAMP)
     WHERE "id" = $1 AND "status" IN ('PENDING', 'RUNNING')`,
    [id],
  );
}

/** Keeps the latest error of a step that may still be retried; the job stays open. */
export async function recordAiJobError(id: string, error: AiErrorInfo, db: Queryable = pool): Promise<void> {
  await db.query(
    `UPDATE "AiJob" SET "errorCode" = $2, "errorMessage" = $3
     WHERE "id" = $1 AND "status" IN ('PENDING', 'RUNNING')`,
    [id, error.code, error.message],
  );
}

export async function markAiJobCompleted(id: string, db: Queryable = pool): Promise<void> {
  await db.query(
    `UPDATE "AiJob" SET "status" = 'COMPLETED', "errorCode" = NULL, "errorMessage" = NULL,
            "finishedAt" = CURRENT_TIMESTAMP
     WHERE "id" = $1 AND "status" IN ('PENDING', 'RUNNING')`,
    [id],
  );
}

/**
 * Closes an open job as FAILED. A reason recorded by a step wins over the
 * fallback. Null when the job was already closed, so a late call changes nothing.
 */
export async function markAiJobFailed(id: string, fallback: AiErrorInfo, db: Queryable = pool): Promise<AiJobRow | null> {
  const { rows } = await db.query<AiJobRow>(
    `UPDATE "AiJob" SET "status" = 'FAILED', "finishedAt" = CURRENT_TIMESTAMP,
            "errorCode" = COALESCE("errorCode", $2), "errorMessage" = COALESCE("errorMessage", $3)
     WHERE "id" = $1 AND "status" IN ('PENDING', 'RUNNING')
     RETURNING ${JOB_COLUMNS}`,
    [id, fallback.code, fallback.message],
  );
  return rows[0] ?? null;
}

/**
 * Closes every open job of this user and kind created before `before` as
 * FAILED, for runs that died without reaching their own failure step.
 */
export async function markStaleAiJobsFailed(
  args: { userId: string; kind: AiJobKind; before: Date },
  db: Queryable = pool,
): Promise<AiJobRow[]> {
  const { rows } = await db.query<AiJobRow>(
    `UPDATE "AiJob" SET "status" = 'FAILED', "finishedAt" = CURRENT_TIMESTAMP,
            "errorCode" = COALESCE("errorCode", 'job.stale'),
            "errorMessage" = COALESCE("errorMessage", 'No result before the job timed out')
     WHERE "userId" = $1 AND "kind" = $2 AND "status" IN ('PENDING', 'RUNNING') AND "createdAt" < $3
     RETURNING ${JOB_COLUMNS}`,
    [args.userId, args.kind, args.before],
  );
  return rows;
}

/** The error code of each entity's latest job, for entities whose job has one. */
export async function listAiJobErrors(entityIds: string[], db: Queryable = pool): Promise<Map<string, string>> {
  if (entityIds.length === 0) return new Map();
  const { rows } = await db.query<{ entityId: string; errorCode: string | null }>(
    `SELECT DISTINCT ON ("entityId") "entityId", "errorCode" FROM "AiJob"
     WHERE "entityId" = ANY($1::uuid[]) ORDER BY "entityId", "attempt" DESC`,
    [entityIds],
  );
  return new Map(rows.flatMap((row) => (row.errorCode ? [[row.entityId, row.errorCode] as const] : [])));
}

/** Claims the refund of a failed job; true only for the first caller. */
export async function claimAiJobRefund(id: string, db: Queryable = pool): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE "AiJob" SET "quotaRefunded" = true
     WHERE "id" = $1 AND "status" = 'FAILED' AND "quotaFeature" IS NOT NULL AND NOT "quotaRefunded"`,
    [id],
  );
  return rowCount === 1;
}

export async function insertAiCall(
  args: {
    jobId: string | null;
    feature: string;
    model: string;
    status: "OK" | "ERROR" | "TIMEOUT";
    errorCode: string | null;
    latencyMs: number;
    inputTokens: number | null;
    outputTokens: number | null;
    release: string | null;
  },
  db: Queryable = pool,
): Promise<void> {
  await db.query(
    `INSERT INTO "AiCall" ("jobId", "feature", "model", "status", "errorCode", "latencyMs", "inputTokens", "outputTokens", "release")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [args.jobId, args.feature, args.model, args.status, args.errorCode, args.latencyMs, args.inputTokens, args.outputTokens, args.release],
  );
}
