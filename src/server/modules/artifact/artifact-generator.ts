import { AppError } from "@/server/lib/errors";
import { runAiTask, type AiCallOptions } from "@/server/modules/ai-job";
import { requireOwnedPassage } from "@/server/modules/passage";
import { StudioArtifactType } from "@/shared/enums";
import {
  questionContentSchema,
  flashcardContentSchema,
  type QuestionContent,
  type FlashcardContent,
} from "@/shared/studio/artifact";
import {
  flashcardGenerationOptionsSchema,
  questionGenerationOptionsSchema,
  type FlashcardGenerationOptions,
  type QuestionGenerationOptions,
} from "@/shared/studio/generation-options";
import { updateArtifactStatus } from "./artifact-repository";
import {
  flashcardsTask,
  normalizeFlashcards,
  normalizeQuestions,
  questionsTask,
  type ArtifactInput,
} from "./artifact-tasks";

export async function generateQuestions(
  passage: string,
  rawOptions: unknown,
  call?: AiCallOptions<ArtifactInput<QuestionGenerationOptions>>,
): Promise<QuestionContent> {
  const options = questionGenerationOptionsSchema.parse(rawOptions ?? {});
  const output = await runAiTask(questionsTask, { passage, options }, call);
  // Fails the workflow (artifact → FAILED) when nothing usable came back.
  return questionContentSchema.parse({ questions: normalizeQuestions(output, options), settings: options });
}

export async function generateFlashcards(
  passage: string,
  rawOptions: unknown,
  call?: AiCallOptions<ArtifactInput<FlashcardGenerationOptions>>,
): Promise<FlashcardContent> {
  const options = flashcardGenerationOptionsSchema.parse(rawOptions ?? {});
  const output = await runAiTask(flashcardsTask, { passage, options }, call);
  return flashcardContentSchema.parse({ cards: normalizeFlashcards(output, options), settings: options });
}

const generators = {
  [StudioArtifactType.QUESTION]: generateQuestions,
  [StudioArtifactType.FLASHCARD]: generateFlashcards,
} as const;

export async function generateAndStoreArtifact(args: {
  artifactId: string;
  userId: string;
  passageId: string;
  type: StudioArtifactType;
  /** Validated against the type's option schema here; missing means defaults. */
  options?: unknown;
  jobId?: string;
}): Promise<void> {
  const passage = await requireOwnedPassage(args.userId, args.passageId);

  const generate = generators[args.type];
  if (!generate) {
    throw new Error(`Unknown artifact type: ${args.type}`);
  }

  const content = await generate(passage.content, args.options, { jobId: args.jobId });

  const artifact = await updateArtifactStatus({
    id: args.artifactId,
    userId: args.userId,
    status: "COMPLETED",
    content,
  });
  if (!artifact) {
    throw new AppError("artifact.not_found", "Artifact not found", { id: args.artifactId });
  }
}
