import { generateObject } from "ai";
import { resolveInstructions, resolveModel, type AiOverrides } from "@/server/lib/ai-overrides";
import { log } from "@/server/lib/logger";
import { trackAiCall } from "@/server/modules/ai-job";
import { buildQuizPrompt, normalizeQuiz, quizOutputSchema, type QuizWord } from "./quiz-prompts";
import { findQuizWords, finishQuiz } from "./quiz-repository";

const QUIZ_MODEL = "openai/gpt-6-luna";

/** Writes the questions, without touching the database, so evals can call it directly. */
export async function generateQuizQuestions(words: QuizWord[], jobId?: string, overrides: AiOverrides = {}) {
  const { instructions, prompt } = buildQuizPrompt(words);
  const model = overrides.model || QUIZ_MODEL;
  const { object } = await trackAiCall({ jobId, feature: "quiz.questions", model }, () =>
    generateObject({
      model: resolveModel(model, "quiz.questions", overrides),
      temperature: overrides.temperature,
      schema: quizOutputSchema,
      abortSignal: AbortSignal.timeout(30_000 + 3_000 * words.length),
      instructions: resolveInstructions(instructions, overrides),
      prompt,
    }),
  );
  return normalizeQuiz(object, words);
}

/**
 * The background half of a quiz: writes the questions for the saved words and
 * stores them. Throws when the model fails or returns too few usable
 * questions, so the workflow can retry and finally mark the quiz FAILED.
 */
export async function generateAndStoreQuiz(quizId: string, jobId?: string): Promise<void> {
  const words = (await findQuizWords(quizId)) as QuizWord[] | null;
  // Deleted with its user while waiting: nothing to write.
  if (!words) return;

  const questions = await generateQuizQuestions(words, jobId);
  if (questions.length < Math.ceil(words.length / 2)) {
    log.warn({ quizId, kept: questions.length, asked: words.length }, "quiz output mostly unusable");
    throw new Error("The model returned too few usable questions");
  }
  await finishQuiz(quizId, { status: "COMPLETED", content: { questions } });
}
