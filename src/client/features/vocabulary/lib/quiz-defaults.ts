import { QUIZ_DEFAULT_SIZE, QUIZ_SIZES, type QuizFilter, type QuizSummary } from "@/shared/vocabulary/quiz-schema";

export type QuizOptions = { setId: string | undefined; filters: QuizFilter[]; size: (typeof QUIZ_SIZES)[number] };

/** The nearest offered size to a past quiz's question count. */
function nearestSize(count: number): QuizOptions["size"] {
  return QUIZ_SIZES.reduce((best, size) => (Math.abs(size - count) < Math.abs(best - count) ? size : best));
}

/**
 * What a new quiz starts from: the deck the learner opened it from, else the
 * last quiz's deck; the last quiz's filters and size; "smart" and 10 questions
 * the first time.
 */
export function quizDefaults(quizzes: QuizSummary[] | undefined, openedFromSetId?: string): QuizOptions {
  const last = quizzes?.[0];
  return {
    setId: openedFromSetId ?? last?.setId ?? undefined,
    filters: last ? last.filters : ["smart"],
    size: last ? nearestSize(last.questionCount) : QUIZ_DEFAULT_SIZE,
  };
}

/** The score of the newest finished quiz on the same deck before this one. */
export function previousScore(quizzes: QuizSummary[] | undefined, quiz: QuizSummary): number | null {
  const earlier = (quizzes ?? []).find(
    (q) =>
      q.id !== quiz.id &&
      q.setId === quiz.setId &&
      q.createdAt < quiz.createdAt &&
      q.status === "COMPLETED" &&
      q.answered === q.questionCount &&
      q.questionCount > 0,
  );
  return earlier ? earlier.correct / earlier.questionCount : null;
}
