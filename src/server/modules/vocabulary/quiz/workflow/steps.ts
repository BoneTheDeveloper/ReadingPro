/**
 * Step functions for quiz generation.
 */
import { generateAndStoreQuiz } from "../quiz-generator";
import { refundQuota } from "@/server/modules/subscription";
import { finishQuiz } from "../quiz-repository";

export interface QuizGenerationInput {
  quizId: string;
}

export async function generateQuizStep(args: QuizGenerationInput) {
  "use step";
  await generateAndStoreQuiz(args.quizId);
}

/** The failure is ours, so the use is given back, once. */
export async function failQuizStep(args: QuizGenerationInput) {
  "use step";
  const userId = await finishQuiz(args.quizId, { status: "FAILED" });
  if (userId) await refundQuota(userId, "review_quiz");
}
