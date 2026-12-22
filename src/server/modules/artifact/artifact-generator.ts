import { generateObject } from "ai";
import { resolveInstructions, resolveModel, type AiOverrides } from "@/server/lib/ai-overrides";
import { AppError } from "@/server/lib/errors";
import { trackAiCall } from "@/server/modules/ai-job";
import { updateArtifactStatus } from "./artifact-repository";
import { requireOwnedPassage } from "@/server/modules/passage";
import {
  questionContentSchema,
  flashcardContentSchema,
  type QuestionContent,
  type FlashcardContent,
} from "@/shared/studio/artifact";
import type { CEFRLevel } from "@/shared/enums";
import { StudioArtifactType } from "@/shared/enums";
import {
  flashcardGenerationOptionsSchema,
  questionGenerationOptionsSchema,
} from "@/shared/studio/generation-options";
import {
  buildFlashcardPrompt,
  buildQuestionPrompt,
  flashcardOutputSchema,
  normalizeFlashcards,
  normalizeQuestions,
  questionOutputSchemaFor,
} from "./artifact-prompts";

const ARTIFACT_MODEL = "openai/gpt-6-luna";
const PASSAGE_CHAR_LIMIT = 10_000;

/** Larger sets take longer to write; give each item its own share of time. */
const timeoutFor = (count: number) => AbortSignal.timeout(30_000 + count * 6_000);

export async function generateQuestions(
  passage: string,
  cefrLevel: CEFRLevel | null,
  rawOptions: unknown,
  jobId: string | undefined,
  overrides: AiOverrides = {},
): Promise<QuestionContent> {
  const options = questionGenerationOptionsSchema.parse(rawOptions ?? {});
  const { instructions, prompt } = buildQuestionPrompt(passage.slice(0, PASSAGE_CHAR_LIMIT), options, cefrLevel);

  const model = overrides.model || ARTIFACT_MODEL;
  const { object } = await trackAiCall({ jobId, feature: "artifact.question", model }, () =>
    generateObject({
      model: resolveModel(model, "artifact.question", overrides),
      temperature: overrides.temperature,
      schema: questionOutputSchemaFor(options),
      abortSignal: timeoutFor(options.count),
      instructions: resolveInstructions(instructions, overrides),
      prompt,
    }),
  );

  // Fails the workflow (artifact → FAILED) when nothing usable came back.
  return questionContentSchema.parse({ questions: normalizeQuestions(object, options), settings: options });
}

export async function generateFlashcards(
  passage: string,
  cefrLevel: CEFRLevel | null,
  rawOptions: unknown,
  jobId: string | undefined,
  overrides: AiOverrides = {},
): Promise<FlashcardContent> {
  const options = flashcardGenerationOptionsSchema.parse(rawOptions ?? {});
  const { instructions, prompt } = buildFlashcardPrompt(passage.slice(0, PASSAGE_CHAR_LIMIT), options, cefrLevel);

  const model = overrides.model || ARTIFACT_MODEL;
  const { object } = await trackAiCall({ jobId, feature: "artifact.flashcard", model }, () =>
    generateObject({
      model: resolveModel(model, "artifact.flashcard", overrides),
      temperature: overrides.temperature,
      schema: flashcardOutputSchema,
      abortSignal: timeoutFor(options.count),
      instructions: resolveInstructions(instructions, overrides),
      prompt,
    }),
  );

  return flashcardContentSchema.parse({ cards: normalizeFlashcards(object, options), settings: options });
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

  const content = await generate(passage.content, passage.cefrLevel, args.options, args.jobId);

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
