import { passageGenerationOptionsSchema, type PassageGenerationOptions } from "@/shared/passage/schema";
import type { CEFRLevel } from "@/shared/enums";
import { AppError } from "@/server/lib/errors";
import { log } from "@/server/lib/logger";
import { runAiTask, type AiCallOptions } from "@/server/modules/ai-job";
import { completePassageProcessing } from "../passage-repository";
import { passageContentTask, passageLevelTask, type PassageContentInput } from "./passage-tasks";
import { splitTitle, titleFromContent } from "./text";

/**
 * Writes the reading passage and its title, without touching the database, so
 * evals can call it directly. The title is null when the model left it out;
 * the passage itself is still usable.
 */
export async function generatePassageContent(
  source: string,
  options: PassageGenerationOptions,
  call?: AiCallOptions<PassageContentInput>,
): Promise<{ title: string | null; content: string }> {
  const passage = splitTitle(await runAiTask(passageContentTask, { source, options }, call));
  if (!passage.content) throw new Error("generation returned empty passage");
  return passage;
}

/** The passage's CEFR level, or null when it could not be rated: a passage is worth keeping without one. */
async function ratePassageLevel(content: string, jobId?: string): Promise<CEFRLevel | null> {
  try {
    return (await runAiTask(passageLevelTask, content, { jobId })).level;
  } catch (error) {
    log.warn({ err: error, jobId }, "could not rate the passage level");
    return null;
  }
}

export async function runPassageProcessing(args: {
  userId: string;
  passageId: string;
  normalizedText: string;
  userTitle: string;
  options?: PassageGenerationOptions;
  jobId?: string;
}): Promise<void> {
  const options = passageGenerationOptionsSchema.parse(args.options ?? {});
  const { title, content } = await generatePassageContent(args.normalizedText, options, { jobId: args.jobId });

  const passage = await completePassageProcessing({
    userId: args.userId,
    passageId: args.passageId,
    content,
    title: title || args.userTitle || titleFromContent(content),
    cefrLevel: await ratePassageLevel(content, args.jobId),
  });
  // Deleted while processing: fail the step so the workflow does not report success.
  if (!passage) {
    throw new AppError("passage.not_found", "Passage not found", { id: args.passageId });
  }
}
