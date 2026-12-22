import { afterEach, describe, expect, it } from "vitest";
import { pool } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { consumeQuota } from "@/server/modules/subscription";
import { createTestPassage } from "@/server/test/passages";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import {
  AI_JOB_STALE_AFTER_MS,
  completeAiJob,
  failAiJob,
  failStaleAiJobs,
  launchAiJob,
  runAiJobStep,
  startAiCall,
} from "./ai-job-service";

const userIds: string[] = [];
afterEach(() => deleteTestUsers(userIds));

/** A user with one passage_import already spent, and a passage to hang jobs on. */
async function setup() {
  const userId = await createTestUser();
  userIds.push(userId);
  await consumeQuota(userId, "passage_import");
  const entityId = await createTestPassage(userId);
  return { userId, entityId };
}

async function launch(userId: string, entityId: string) {
  return launchAiJob(
    { kind: "PASSAGE", entityId, userId, quotaFeature: "passage_import" },
    async () => {},
    async () => {},
  );
}

async function used(userId: string): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(
    `SELECT COALESCE(SUM("count"), 0)::int AS "count" FROM "UsageCounter"
     WHERE "userId" = $1 AND "feature" = 'passage_import'`,
    [userId],
  );
  return rows[0].count;
}

async function job(id: string) {
  const { rows } = await pool.query(
    `SELECT "status", "errorCode", "quotaRefunded", "attempt", "startedAt", "finishedAt" FROM "AiJob" WHERE "id" = $1`,
    [id],
  );
  return rows[0];
}

const timeout = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });

describe("AI job lifecycle", () => {
  it("fails the entity and the job and refunds when the workflow cannot start", async () => {
    const { userId, entityId } = await setup();
    let entityFailed = false;

    const error = await launchAiJob(
      { kind: "PASSAGE", entityId, userId, quotaFeature: "passage_import" },
      async () => {
        throw new Error("queue unavailable");
      },
      async () => {
        entityFailed = true;
      },
    ).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(entityFailed).toBe(true);
    const { rows } = await pool.query(`SELECT "status", "errorCode", "quotaRefunded" FROM "AiJob" WHERE "entityId" = $1`, [entityId]);
    expect(rows[0]).toMatchObject({ status: "FAILED", errorCode: "workflow.start_failed", quotaRefunded: true });
    expect(await used(userId)).toBe(0);
  });

  it("keeps the step's error reason and refunds once, however often the failure step runs", async () => {
    const { userId, entityId } = await setup();
    const jobId = await launch(userId, entityId);

    await expect(runAiJobStep(jobId, async () => Promise.reject(timeout()))).rejects.toThrow();
    expect(await job(jobId)).toMatchObject({ status: "RUNNING", errorCode: "ai.timeout" });

    await failAiJob(jobId);
    await failAiJob(jobId);

    expect(await job(jobId)).toMatchObject({ status: "FAILED", errorCode: "ai.timeout", quotaRefunded: true });
    expect(await used(userId)).toBe(0);
  });

  it("keeps the quota use when the user's input caused the failure", async () => {
    const { userId, entityId } = await setup();
    const jobId = await launch(userId, entityId);

    const noTranscript = new AppError("youtube.no_transcript", "Video has no transcript");
    await expect(runAiJobStep(jobId, async () => Promise.reject(noTranscript))).rejects.toThrow();
    await failAiJob(jobId);

    expect(await job(jobId)).toMatchObject({ status: "FAILED", errorCode: "youtube.no_transcript", quotaRefunded: false });
    expect(await used(userId)).toBe(1);
  });

  it("does not reopen or refund a completed job", async () => {
    const { userId, entityId } = await setup();
    const jobId = await launch(userId, entityId);

    await runAiJobStep(jobId, async () => completeAiJob(jobId));
    await failAiJob(jobId);

    const row = await job(jobId);
    expect(row).toMatchObject({ status: "COMPLETED", errorCode: null, quotaRefunded: false });
    expect(row.startedAt).not.toBeNull();
    expect(row.finishedAt).not.toBeNull();
    expect(await used(userId)).toBe(1);
  });

  it("numbers each run of the same entity as the next attempt", async () => {
    const { userId, entityId } = await setup();
    await launch(userId, entityId);
    const second = await launch(userId, entityId);
    expect((await job(second)).attempt).toBe(2);
  });

  it("fails and refunds only the user's open jobs older than the stale limit", async () => {
    const { userId, entityId } = await setup();
    const staleJob = await launch(userId, entityId);
    const freshEntity = await createTestPassage(userId);
    const freshJob = await launch(userId, freshEntity);
    await pool.query(`UPDATE "AiJob" SET "createdAt" = $2 WHERE "id" = $1`, [
      staleJob,
      new Date(Date.now() - AI_JOB_STALE_AFTER_MS - 60_000),
    ]);

    expect(await failStaleAiJobs(userId, "PASSAGE")).toEqual([entityId]);
    expect(await job(staleJob)).toMatchObject({ status: "FAILED", errorCode: "job.stale", quotaRefunded: true });
    expect((await job(freshJob)).status).toBe("PENDING");
    expect(await used(userId)).toBe(0);
    // Other kinds are left alone.
    expect(await failStaleAiJobs(userId, "ARTIFACT")).toEqual([]);
  });
});

describe("AI call tracking", () => {
  async function calls(jobId: string) {
    const { rows } = await pool.query(
      `SELECT "feature", "model", "status", "errorCode", "inputTokens", "outputTokens", "latencyMs"
       FROM "AiCall" WHERE "jobId" = $1 ORDER BY "createdAt"`,
      [jobId],
    );
    return rows;
  }

  it("records the outcome and token use of each call", async () => {
    const { userId, entityId } = await setup();
    const jobId = await launch(userId, entityId);
    const call = { jobId, feature: "passage.content", model: "test/model" };

    await startAiCall(call).succeed({ inputTokens: 120, outputTokens: 40 });
    await startAiCall(call).fail(timeout());

    const rows = await calls(jobId);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ status: "OK", errorCode: null, inputTokens: 120, outputTokens: 40, model: "test/model" });
    expect(rows[1]).toMatchObject({ status: "TIMEOUT", errorCode: "ai.timeout", inputTokens: null });
    expect(rows[0].latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("records only the first outcome of a call", async () => {
    const { userId, entityId } = await setup();
    const jobId = await launch(userId, entityId);
    const call = startAiCall({ jobId, feature: "chat.answer", model: "test/model" });
    await call.fail(new Error("stream broke"));
    await call.succeed({ inputTokens: 1, outputTokens: 1 });

    const rows = await calls(jobId);
    expect(rows.map((row) => row.status)).toEqual(["ERROR"]);
  });

  it("never fails the call over a bad record", async () => {
    // A job id that does not exist breaks the insert's foreign key.
    const orphan = { jobId: "00000000-0000-0000-0000-000000000000", feature: "passage.content", model: "test/model" };
    await expect(startAiCall(orphan).succeed(undefined)).resolves.toBeUndefined();
  });
});
