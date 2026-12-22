/**
 * Step functions for passage processing.
 */
import { preprocessPassage } from "../ingestion/preprocess";
import { runPassageProcessing } from "../ingestion/generate";
import { AppError } from "@/server/lib/errors";
import { completeAiJob, failAiJob, runAiJobStep } from "@/server/modules/ai-job";
import { failPassageProcessing } from "../passage-repository";
import type { CreatePassageInput } from "@/shared/passage/schema";

export interface PassageProcessingInput {
  passageId: string;
  input: CreatePassageInput;
  userId: string;
  /** Absent on runs started before AI jobs existed. */
  jobId?: string;
}

export async function preprocessStep(args: PassageProcessingInput) {
  "use step";
  return runAiJobStep(args.jobId, async () => {
    const { normalized } = await preprocessPassage(args.input);
    return { normalized };
  });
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
      userTitle: args.input.title,
      options: args.input.options,
      jobId: args.jobId,
    });
    await completeAiJob(args.jobId);
  });
}

export async function failStep(args: PassageProcessingInput) {
  "use step";
  const passage = await failPassageProcessing({
    passageId: args.passageId,
    userId: args.userId,
  });
  await failAiJob(args.jobId);
  if (!passage) {
    throw new AppError("passage.not_found", "Passage not found", { id: args.passageId });
  }
}
