/**
 * Step functions for passage processing.
 */
import { FatalError } from "workflow";
import { normalizeSource, requireEnoughWords } from "../ingestion/preprocess";
import { fetchTranscript } from "../ingestion/youtube-transcript";
import { runPassageProcessing } from "../ingestion/generate";
import { AppError } from "@/server/lib/errors";
import { completeAiJob, failAiJob, runAiJobStep } from "@/server/modules/ai-job";
import { failPassageProcessing } from "../passage-repository";
import type { SourceType } from "@/shared/enums";
import type { PassageGenerationOptions } from "@/shared/passage/schema";

/** What to rewrite: the text the user gave, or the video whose captions are still to be fetched. */
export type PassageSource = { text: string } | { videoId: string };

export interface PassageProcessingInput {
  passageId: string;
  sourceType: SourceType;
  title: string;
  source: PassageSource;
  options: PassageGenerationOptions;
  userId: string;
  /** Absent on runs started before AI jobs existed. */
  jobId?: string;
}

export async function preprocessStep(args: PassageProcessingInput) {
  "use step";
  try {
    return await runAiJobStep(args.jobId, async () => ({
      normalized: normalizeSource(args.sourceType, await loadSource(args.source)),
    }));
  } catch (error) {
    // Captions that are missing, too short or refused stay so, and each request
    // costs a credit. The job has already recorded the reason.
    if (error instanceof AppError) throw new FatalError(error.message);
    throw error;
  }
}

async function loadSource(source: PassageSource): Promise<string> {
  if ("text" in source) return source.text;
  const transcript = await fetchTranscript(source.videoId);
  requireEnoughWords(transcript);
  return transcript;
}

export async function aiProcessStep(
  args: PassageProcessingInput & { normalized: string },
) {
  "use step";
  await runAiJobStep(args.jobId, async () => {
    await runPassageProcessing({
      passageId: args.passageId,
      userId: args.userId,
      normalizedText: args.normalized,
      userTitle: args.title,
      options: args.options,
      jobId: args.jobId,
    });
    await completeAiJob(args.jobId);
  });
}

export async function failStep(args: PassageProcessingInput) {
  "use step";
  // The job first: it gives the import back, so the usage is right once the card shows the failure.
  await failAiJob(args.jobId);
  const passage = await failPassageProcessing({
    passageId: args.passageId,
    userId: args.userId,
  });
  if (!passage) {
    throw new AppError("passage.not_found", "Passage not found", { id: args.passageId });
  }
}
