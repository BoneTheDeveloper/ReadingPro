import { generateObject } from "ai";
import { log } from "@/server/lib/logger";
import { trackAiCall } from "@/server/modules/ai-job";
import { buildQuizPrompt, normalizeQuiz, quizOutputSchema, type QuizWord } from "./quiz-prompts";
import { findQuizWords, finishQuiz } from "./quiz-repository";

const MODEL = "openai/gpt-4o-mini";

/**
 * The background half of a quiz: writes the questions for the saved words and
 * stores them. Throws when the model fails or returns too few usable
 * questions, so the workflow can retry and finally mark the quiz FAILED.
 */
export async function generateAndStoreQuiz(quizId: string, jobId?: string): Promise<void> {
  const words = (await findQuizWords(quizId)) as QuizWord[] | null;
  // Deleted with its user while waiting: nothing to write.
  if (!words) return;

  const { instructions, prompt } = buildQuizPrompt(words);
  const { object } = await trackAiCall({ jobId, feature: "quiz.questions", model: MODEL }, () =>
    generateObject({
      model: MODEL,
      schema: quizOutputSchema,
      abortSignal: AbortSignal.timeout(30_000 + 3_000 * words.length),
      instructions,
      prompt,
    }),
  );

  const questions = normalizeQuiz(object, words);
  if (questions.length < Math.ceil(words.length / 2)) {
    log.warn({ quizId, kept: questions.length, asked: words.length }, "quiz output mostly unusable");
    throw new Error("The model returned too few usable questions");
  }
  await finishQuiz(quizId, { status: "COMPLETED", content: { questions } });
}
