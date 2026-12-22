import {
  passageGenerationOptionsSchema,
  type PassageGenerationOptions,
  type PassageMetadata,
} from "@/shared/passage/schema";
import { AppError } from "@/server/lib/errors";
import { runAiTask, type AiOverrides } from "@/server/modules/ai-job";
import { completePassageProcessing } from "../passage-repository";
import { passageContentTask, passageTitleTask } from "./passage-tasks";
import { titleFromContent } from "./text";

/** What evals may change: the passage call, and the title call under `title`. */
export type PassageGenerationOverrides = AiOverrides & { title?: Omit<AiOverrides, "wrapModel"> };

export type GeneratedPassage = {
  content: string;
  /** Null when only the title failed; the passage itself is still usable. */
  metadata: PassageMetadata | null;
};

/**
 * Writes the reading passage and its title, without touching the database, so
 * evals can call it directly.
 */
export async function generatePassageContent(args: {
  normalizedText: string;
  options?: PassageGenerationOptions;
  jobId?: string;
  overrides?: PassageGenerationOverrides;
}): Promise<GeneratedPassage> {
  const { normalizedText: source, jobId, overrides } = args;
  const options = passageGenerationOptionsSchema.parse(args.options ?? {});
  const [metadata, content] = await Promise.allSettled([
    runAiTask(passageTitleTask, source, {
      jobId,
      overrides: overrides && { ...overrides.title, wrapModel: overrides.wrapModel },
    }),
    runAiTask(passageContentTask, { source, options }, { jobId, overrides }),
  ]);

  if (content.status === "rejected") throw content.reason;
  const passage = content.value.trim();
  if (!passage) throw new Error("generation returned empty passage");
  return { content: passage, metadata: metadata.status === "fulfilled" ? metadata.value : null };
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
  const { content, metadata: meta } = await generatePassageContent({
    normalizedText: args.normalizedText,
    options,
    jobId: args.jobId,
  });

  const passage = await completePassageProcessing({
    userId: args.userId,
    passageId: args.passageId,
    content,
    title: meta?.title || args.userTitle || titleFromContent(content),
    // The level the learner asked for. A model's guess is too unreliable to show as one.
    cefrLevel: options.targetLevel !== "AUTO" ? options.targetLevel : null,
  });
  // Deleted while processing: fail the step so the workflow does not report success.
  if (!passage) {
    throw new AppError("passage.not_found", "Passage not found", { id: args.passageId });
  }
}
