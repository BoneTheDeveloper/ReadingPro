import { consumeQuota, getUserTier } from "@/server/modules/subscription";
import { PLAN_PASSAGE_LIMITS, type PlanTier } from "@/shared/plan/plans";
import { passageGenerationOptionsSchema } from "@/shared/passage/schema";
import { start } from "workflow/api";
import { AppError } from "@/server/lib/errors";
import { failStaleAiJobs, launchAiJob, listAiJobErrors } from "@/server/modules/ai-job";
import type { CreatePassageInput, Passage, PassageListItem } from "@/shared/passage/schema";
import {
  createPassageForUser,
  deletePassageForUser as deletePassageRow,
  failPendingPassages,
  findPassageForUser,
  listPassagesForUser as listPassageRows,
} from "./passage-repository";
import { requireEnoughWords } from "./ingestion/preprocess";
import { requireImportableVideo } from "./ingestion/youtube-transcript";
import { passageProcessingWorkflow } from "./workflow/index";
import type { PassageSource } from "./workflow/steps";

/**
 * The user's passages, each failed one with the reason its processing recorded.
 * Passages whose processing died without reaching its failure step are failed first.
 */
export async function listPassagesForUser(userId: string): Promise<PassageListItem[]> {
  await failPendingPassages(userId, await failStaleAiJobs(userId, "PASSAGE"));
  const passages = await listPassageRows(userId);
  const failedIds = passages.filter((passage) => passage.status === "FAILED").map((passage) => passage.id);
  const errors = await listAiJobErrors(failedIds);
  return passages.map((passage) => ({ ...passage, failureReason: errors.get(passage.id) ?? null }));
}

/**
 * The video, with one import already spent. Only the free check runs here; the
 * captions can take many seconds, so the workflow fetches them. It gives the
 * import back when they cannot be used.
 */
async function spendImportOnVideo(userId: string, youtubeUrl: string): Promise<PassageSource> {
  const videoId = await requireImportableVideo(youtubeUrl);
  await consumeQuota(userId, "passage_import");
  return { videoId };
}

/** The text, with one import already spent; a text outside the tier's size limits spends nothing. */
async function spendImportOnText(userId: string, text: string, tier: PlanTier): Promise<PassageSource> {
  const words = requireEnoughWords(text);
  const max = PLAN_PASSAGE_LIMITS[tier].maxSourceWords;
  if (words > max) {
    throw new AppError("passage.too_long", "Source is too long for the plan", { words, max, tier });
  }
  await consumeQuota(userId, "passage_import");
  return { text };
}

/**
 * Saves the passage as PENDING and hands it to the processing workflow. A text
 * or video that is already known to be unusable is rejected before anything is
 * saved, and never costs the user an import.
 */
export async function submitPassageForUser(
  userId: string,
  input: CreatePassageInput,
): Promise<Passage> {
  const tier = await getUserTier(userId);
  const source =
    input.sourceType === "YOUTUBE"
      ? await spendImportOnVideo(userId, input.youtubeUrl)
      : await spendImportOnText(userId, input.text, tier);

  // A longer target than the tier allows is lowered, not refused.
  const options = passageGenerationOptionsSchema.parse(input.options ?? {});
  const clamped = { ...options, targetWords: Math.min(options.targetWords, PLAN_PASSAGE_LIMITS[tier].maxTargetWords) };

  const passage = await createPassageForUser({
    userId,
    sourceType: input.sourceType,
    youtubeUrl: input.sourceType === "YOUTUBE" ? input.youtubeUrl : null,
  });

  await launchAiJob(
    { kind: "PASSAGE", entityId: passage.id, userId, quotaFeature: "passage_import" },
    (jobId) =>
      start(passageProcessingWorkflow, [
        { passageId: passage.id, sourceType: input.sourceType, title: input.title, source, options: clamped, userId, jobId },
      ]),
    () => failPendingPassages(userId, [passage.id]),
  );

  return passage;
}

export async function requireOwnedPassage(userId: string, id: string): Promise<Passage> {
  const passage = await findPassageForUser(userId, id);
  if (!passage) throw new AppError("passage.not_found", "Passage not found", { id });
  return passage;
}

/** Content is empty until processing completes, so only a COMPLETED passage can be read or studied. */
export async function requireReadyPassage(userId: string, id: string): Promise<Passage> {
  const passage = await findPassageForUser(userId, id);
  if (!passage || passage.status !== "COMPLETED") {
    throw new AppError("passage.not_ready", "Passage is not ready");
  }
  return passage;
}

export async function deletePassageForUser(userId: string, id: string): Promise<void> {
  const deleted = await deletePassageRow(userId, id);
  if (!deleted) throw new AppError("passage.not_found", "Passage not found", { id });
}
