import { log } from "@/server/lib/logger";
import { runAiTask, type AiCallOptions } from "@/server/modules/ai-job";
import { findQuizWords, finishQuiz } from "./quiz-repository";
import { normalizeQuiz, quizTask, type QuizWord } from "./quiz-tasks";

/** Writes the questions, without touching the database, so evals can call it directly. */
export async function generateQuizQuestions(words: QuizWord[], options?: AiCallOptions<QuizWord[]>) {
  return normalizeQuiz(await runAiTask(quizTask, words, options), words);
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

  const questions = await generateQuizQuestions(words, { jobId });
  if (questions.length < Math.ceil(words.length / 2)) {
    log.warn({ quizId, kept: questions.length, asked: words.length }, "quiz output mostly unusable");
    throw new Error("The model returned too few usable questions");
  }
  await finishQuiz(quizId, { status: "COMPLETED", content: { questions } });
}
