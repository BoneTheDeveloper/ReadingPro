import { passageGenerationOptionsSchema, type PassageGenerationOptions } from "@/shared/passage/schema";
import { AppError } from "@/server/lib/errors";
import { runAiTask, type AiCallOptions } from "@/server/modules/ai-job";
import { completePassageProcessing } from "../passage-repository";
import { passageContentTask } from "./passage-tasks";
import { splitTitle, titleFromContent } from "./text";

/**
 * Writes the reading passage and its title, without touching the database, so
 * evals can call it directly. The title is null when the model left it out;
 * the passage itself is still usable.
 */
export async function generatePassageContent(
  source: string,
  options: PassageGenerationOptions,
  call?: AiCallOptions,
): Promise<{ title: string | null; content: string }> {
  const passage = splitTitle(await runAiTask(passageContentTask, { source, options }, call));
  if (!passage.content) throw new Error("generation returned empty passage");
  return passage;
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
    // The level the learner asked for. A model's guess is too unreliable to show as one.
    cefrLevel: options.targetLevel !== "AUTO" ? options.targetLevel : null,
  });
  // Deleted while processing: fail the step so the workflow does not report success.
  if (!passage) {
    throw new AppError("passage.not_found", "Passage not found", { id: args.passageId });
  }
}
