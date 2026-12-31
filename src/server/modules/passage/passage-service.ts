import { consumeQuota, getUserTier, refundQuota } from "@/server/modules/subscription";
import { MIN_SOURCE_WORDS, PLAN_PASSAGE_LIMITS, countWords, type PlanTier } from "@/shared/plan/plans";
import { passageGenerationOptionsSchema } from "@/shared/passage/schema";
import { start } from "workflow/api";
import { AppError } from "@/server/lib/errors";
import { failStaleAiJobs, launchAiJob } from "@/server/modules/ai-job";
import type { CreatePassageInput, Passage, PassageListItem } from "@/shared/passage/schema";
import {
  createPassageForUser,
  deletePassageForUser as deletePassageRow,
  failPendingPassages,
  findPassageForUser,
  listPassagesForUser as listPassageRows,
} from "./passage-repository";
import { fetchTranscript, requireImportableVideo } from "./ingestion/youtube-transcript";
import { passageProcessingWorkflow } from "./workflow/index";

/** Passages whose processing died without reaching its failure step are failed first. */
export async function listPassagesForUser(userId: string): Promise<PassageListItem[]> {
  await failPendingPassages(userId, await failStaleAiJobs(userId, "PASSAGE"));
  return listPassageRows(userId);
}

function requireEnoughWords(source: string): number {
  const words = countWords(source);
  if (words < MIN_SOURCE_WORDS) {
    throw new AppError("passage.too_short", "Source is too short", { words, min: MIN_SOURCE_WORDS });
  }
  return words;
}

/**
 * The video's captions, with one import already spent. The import is spent
 * first so that a user with none left cannot run up caption requests, and is
 * given back whenever the captions cannot be used.
 */
async function spendImportOnVideo(userId: string, youtubeUrl: string): Promise<string> {
  const videoId = await requireImportableVideo(youtubeUrl);
  await consumeQuota(userId, "passage_import");
  try {
    const transcript = await fetchTranscript(videoId);
    requireEnoughWords(transcript);
    return transcript;
  } catch (error) {
    await refundQuota(userId, "passage_import");
    throw error;
  }
}

/** The text, with one import already spent; a text outside the tier's size limits spends nothing. */
async function spendImportOnText(userId: string, text: string, tier: PlanTier): Promise<string> {
  const words = requireEnoughWords(text);
  const max = PLAN_PASSAGE_LIMITS[tier].maxSourceWords;
  if (words > max) {
    throw new AppError("passage.too_long", "Source is too long for the plan", { words, max, tier });
  }
  await consumeQuota(userId, "passage_import");
  return text;
}

/**
 * Saves the passage as PENDING and hands it to the processing workflow. A
 * source that cannot be used is rejected before anything is saved, and never
 * costs the user an import.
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
