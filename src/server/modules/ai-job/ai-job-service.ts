import { log } from "@/server/lib/logger";
import { refundQuota } from "@/server/modules/subscription";
import type { MeteredFeature } from "@/shared/plan/plans";
import { classifyAiError, isUserCaused, type AiErrorInfo } from "./ai-job-errors";
import {
  claimAiJobRefund,
  insertAiCall,
  insertAiJob,
  markAiJobCompleted,
  markAiJobFailed,
  markAiJobRunning,
  markStaleAiJobsFailed,
  recordAiJobError,
  type AiJobKind,
  type AiJobRow,
} from "./ai-job-repository";

/** Longer than any step's AI timeout with its retries; an open job older than this is dead. */
export const AI_JOB_STALE_AFTER_MS = 30 * 60_000;

const WORKFLOW_FAILED: AiErrorInfo = { code: "internal", message: "The workflow failed" };

/** Gives the quota use back once, unless the user's input caused the failure. */
async function refundIfOurs(job: AiJobRow): Promise<void> {
  if (!job.quotaFeature || isUserCaused(job.errorCode ?? WORKFLOW_FAILED.code)) return;
  if (await claimAiJobRefund(job.id)) await refundQuota(job.userId, job.quotaFeature);
}

/**
 * Records a job for an entity already saved as PENDING, then starts its
 * workflow with the job id. When the workflow cannot start, the entity and the
 * job fail at once and the quota use is given back, so nothing waits forever.
 */
export async function launchAiJob(
  job: { kind: AiJobKind; entityId: string; userId: string; quotaFeature: MeteredFeature | null },
  startWorkflow: (jobId: string) => Promise<unknown>,
  failEntity: () => Promise<unknown>,
): Promise<string> {
  const row = await insertAiJob(job);
  try {
    await startWorkflow(row.id);
  } catch (error) {
    const reason = { code: "workflow.start_failed", message: classifyAiError(error).message };
    log.error({ err: error, jobId: row.id, kind: job.kind }, "workflow did not start");
    await failEntity();
    const failed = await markAiJobFailed(row.id, reason);
    if (failed) await refundIfOurs(failed);
    throw error;
  }
  return row.id;
}

/**
 * Runs one step's work for a job. A thrown error is classified here, where
 * its class is still known, and kept on the job before the step is retried.
 * Runs started without a job id (before jobs existed) skip the bookkeeping.
 */
export async function runAiJobStep<T>(jobId: string | undefined, work: () => Promise<T>): Promise<T> {
  if (jobId) await markAiJobRunning(jobId);
  try {
    return await work();
  } catch (error) {
    if (jobId) {
      await recordAiJobError(jobId, classifyAiError(error)).catch((recordError: unknown) => {
        log.warn({ err: recordError, jobId }, "could not record the job error");
      });
    }
    throw error;
  }
}

export async function completeAiJob(jobId: string | undefined): Promise<void> {
  if (jobId) await markAiJobCompleted(jobId);
}

/** Closes the job as FAILED and refunds once; safe to call more than once. */
export async function failAiJob(jobId: string | undefined): Promise<void> {
  if (!jobId) return;
  const job = await markAiJobFailed(jobId, WORKFLOW_FAILED);
  if (job) await refundIfOurs(job);
}

/**
 * Fails the user's open jobs of this kind that are older than the stale limit
 * and refunds them. Returns their entity ids so the owning module can mark its
 * rows FAILED. Called when a list is read, so it needs no scheduler.
 */
export async function failStaleAiJobs(userId: string, kind: AiJobKind, now = new Date()): Promise<string[]> {
  const stale = await markStaleAiJobsFailed({ userId, kind, before: new Date(now.getTime() - AI_JOB_STALE_AFTER_MS) });
  for (const job of stale) {
    log.warn({ jobId: job.id, kind, entityId: job.entityId }, "stale AI job failed");
    await refundIfOurs(job);
  }
  return stale.map((job) => job.entityId);
}

type Usage = { inputTokens?: number | undefined; outputTokens?: number | undefined };

/**
 * Times one model call and records its model, outcome and token use, against
 * its job when it has one. Only the first outcome counts: a broken stream
 * reports its error and may still report an end. A failed insert is logged and
 * never fails the call.
 */
export function startAiCall(call: { jobId: string | undefined; feature: string; model: string }) {
  const startedAt = performance.now();
  let recorded = false;
  const record = async (status: "OK" | "ERROR" | "TIMEOUT", errorCode: string | null, usage: Usage | undefined) => {
    if (recorded) return;
    recorded = true;
    await insertAiCall({
      jobId: call.jobId ?? null,
      feature: call.feature,
      model: call.model,
      status,
      errorCode,
      latencyMs: Math.round(performance.now() - startedAt),
      inputTokens: usage?.inputTokens ?? null,
      outputTokens: usage?.outputTokens ?? null,
      // Set by Vercel; it pins the prompt, schema and settings that ran.
      release: process.env.VERCEL_GIT_COMMIT_SHA || null,
    }).catch((error: unknown) => log.warn({ err: error, ...call }, "could not record the AI call"));
  };

  return {
    succeed: (usage: Usage | undefined) => record("OK", null, usage),
    fail: async (error: unknown) => {
      const { code, message } = classifyAiError(error);
      log.warn({ ...call, code, message }, "AI call failed");
      const usage = error instanceof Error && "usage" in error ? (error.usage as Usage | undefined) : undefined;
      await record(code === "ai.timeout" ? "TIMEOUT" : "ERROR", code, usage);
    },
  };
}
