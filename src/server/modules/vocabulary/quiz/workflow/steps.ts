/**
 * Step functions for quiz generation.
 */
import { completeAiJob, failAiJob, runAiJobStep } from "@/server/modules/ai-job";
import { refundQuota } from "@/server/modules/subscription";
import { generateAndStoreQuiz } from "../quiz-generator";
import { finishQuiz } from "../quiz-repository";

export interface QuizGenerationInput {
  quizId: string;
  /** Absent on runs started before AI jobs existed. */
  jobId?: string;
}

export async function generateQuizStep(args: QuizGenerationInput) {
  "use step";
  await runAiJobStep(args.jobId, async () => {
    await generateAndStoreQuiz(args.quizId, args.jobId);
    await completeAiJob(args.jobId);
  });
}

/** The failure is ours, so the use is given back, once: by the job, or here for a run without one. */
export async function failQuizStep(args: QuizGenerationInput) {
  "use step";
  const userId = await finishQuiz(args.quizId, { status: "FAILED" });
  if (args.jobId) await failAiJob(args.jobId);
  else if (userId) await refundQuota(userId, "review_quiz");
}
