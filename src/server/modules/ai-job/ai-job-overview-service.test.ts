import { afterEach, describe, expect, it } from "vitest";
import app from "@/server/app";
import { pool } from "@/server/lib/db";
import { isAdminUser } from "@/server/modules/admin";
import { createTestPassage } from "@/server/test/passages";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import { getAiOverview } from "./ai-job-overview-service";

const userIds: string[] = [];
afterEach(() => deleteTestUsers(userIds));

// Rows are dated in 2100 so the window holds only this test's data, whatever
// else the shared local database contains.
const NOW = new Date("2100-01-02T12:00:00Z");
const at = (iso: string) => new Date(`2100-01-${iso}Z`);

async function insertJob(args: {
  userId: string;
  entityId: string;
  kind: "PASSAGE" | "QUIZ";
  status: string;
  createdAt: Date;
  finishedAt?: Date;
  errorCode?: string;
  quotaRefunded?: boolean;
}): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO "AiJob" ("kind", "entityId", "userId", "status", "errorCode", "errorMessage",
                          "quotaRefunded", "createdAt", "finishedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING "id"`,
    [
      args.kind,
      args.entityId,
      args.userId,
      args.status,
      args.errorCode ?? null,
      args.errorCode ? `${args.errorCode} happened` : null,
      args.quotaRefunded ?? false,
      args.createdAt,
      args.finishedAt ?? null,
    ],
  );
  return rows[0].id;
}

async function insertCall(jobId: string, status: string, latencyMs: number, createdAt: Date): Promise<void> {
  await pool.query(
    `INSERT INTO "AiCall" ("jobId", "feature", "model", "status", "latencyMs", "inputTokens", "outputTokens", "createdAt")
     VALUES ($1, 'passage.content', 'test/model', $2, $3, 100, 50, $4)`,
    [jobId, status, latencyMs, createdAt],
  );
}

describe("getAiOverview", () => {
  it("aggregates calls and jobs inside the window only", async () => {
    const userId = await createTestUser();
    userIds.push(userId);
    const entityId = await createTestPassage(userId);

    const done = await insertJob({
      userId, entityId, kind: "PASSAGE", status: "COMPLETED",
      createdAt: at("02T10:00:00"), finishedAt: at("02T10:00:20"),
    });
    const failed = await insertJob({
      userId, entityId, kind: "PASSAGE", status: "FAILED", errorCode: "ai.timeout",
      quotaRefunded: true, createdAt: at("02T11:00:00"), finishedAt: at("02T11:01:00"),
    });
    // Outside the 24h window.
    const old = await insertJob({ userId, entityId, kind: "QUIZ", status: "FAILED", errorCode: "internal", createdAt: at("01T08:00:00") });

    await insertCall(done, "OK", 1_000, at("02T10:00:05"));
    await insertCall(done, "OK", 3_000, at("02T10:00:10"));
    await insertCall(failed, "TIMEOUT", 60_000, at("02T11:00:30"));
    await insertCall(old, "ERROR", 500, at("01T08:00:01"));

    const overview = await getAiOverview("24h", NOW);

    expect(overview.since).toBe("2100-01-01T12:00:00.000Z");
    expect(overview.calls).toEqual([
      {
        feature: "passage.content", model: "test/model", calls: 3, errors: 0, timeouts: 1,
        p50Ms: 3_000, p95Ms: 54_300, maxMs: 60_000, inputTokens: 300, outputTokens: 150,
      },
    ]);
    expect(overview.jobs).toEqual([
      { kind: "PASSAGE", total: 2, completed: 1, failed: 1, open: 0, refunded: 1, p50Ms: 40_000 },
    ]);
    expect(overview.failureReasons).toEqual([
      { kind: "PASSAGE", errorCode: "ai.timeout", count: 1, lastAt: "2100-01-02T11:00:00.000Z" },
    ]);
    expect(overview.daily).toEqual([{ day: "2100-01-02", calls: 3, errors: 0, timeouts: 1 }]);
    expect(overview.recentFailures.map((job) => [job.id, job.errorCode, job.quotaRefunded])).toEqual([
      [failed, "ai.timeout", true],
    ]);
  });
});

describe("admin access", () => {
  it("counts only users with an AdminUser row", async () => {
    const admin = await createTestUser();
    const member = await createTestUser();
    userIds.push(admin, member);
    await pool.query(`INSERT INTO "AdminUser" ("userId") VALUES ($1)`, [admin]);

    expect(await isAdminUser(admin)).toBe(true);
    expect(await isAdminUser(member)).toBe(false);
  });

  it("needs a session", async () => {
    const res = await app.request("/api/admin/ai/overview");
    expect(res.status).toBe(401);
    expect((await res.json()).error.reason).toBe("auth.required");
  });
});
