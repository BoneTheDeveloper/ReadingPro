import { start } from "workflow/api";
import { AppError } from "@/server/lib/errors";
import { shuffle } from "@/server/lib/shuffle";
import { failStaleAiJobs, launchAiJob } from "@/server/modules/ai-job";
import { consumeQuota, getUserTier, refundQuota } from "@/server/modules/subscription";
import {
  QUIZ_MIN_WORDS,
  QuizContentSchema,
  type QuizApplyInput,
  type QuizApplyResponse,
  type QuizCreateInput,
  type QuizDetail,
  type QuizProgressInput,
  type QuizQuestion,
  type QuizSummary,
} from "@/shared/vocabulary/quiz-schema";
import { findCardForUser } from "../cards/vocabulary-card-repository";
import { startOfDayInTimeZone } from "../fsrs-scheduler";
import { applyRating } from "../review/review-service";
import { loadStudyUser } from "../review/study-day";
import { findSetForUser } from "../sets/vocabulary-set-repository";
import { assignTypes } from "./quiz-tasks";
import {
  findQuizForUser,
  finishQuiz,
  insertQuiz,
  listQuizCandidates,
  listQuizzesForUser,
  markQuizApplied,
  requeueQuiz,
  updateQuizProgress,
  type QuizRow,
  type WordFilter,
} from "./quiz-repository";
import { quizGenerationWorkflow } from "./workflow/index";

const LIST_LIMIT = 10;

async function requirePro(userId: string): Promise<void> {
  if ((await getUserTier(userId)) !== "PRO") {
    throw new AppError("plan.pro_required", "The AI review quiz requires the Pro tier");
  }
}

function questionsOf(row: QuizRow): QuizQuestion[] | null {
  if (row.status !== "COMPLETED") return null;
  const parsed = QuizContentSchema.safeParse(row.content);
  return parsed.success ? parsed.data.questions : null;
}

function answersOf(row: QuizRow): number[] {
  const answers = (row.progress as { answers?: unknown } | null)?.answers;
  return Array.isArray(answers) ? answers.filter((a): a is number => typeof a === "number") : [];
}

function toDetail(row: QuizRow): QuizDetail {
  const questions = questionsOf(row);
  const answers = answersOf(row);
  return {
    id: row.id,
    setId: row.setId,
    status: row.status,
    setName: row.setName,
    filters: row.filters,
    questionCount: questions?.length ?? (Array.isArray(row.words) ? row.words.length : 0),
    answered: answers.length,
    correct: questions ? answers.filter((a, i) => questions[i]?.correctIndex === a).length : 0,
    appliedAt: row.appliedAt,
    createdAt: row.createdAt,
    questions,
    answers,
  };
}

const toSummary = (row: QuizRow): QuizSummary => {
  const { questions: _q, answers: _a, ...summary } = toDetail(row);
  return summary;
};

async function requireQuiz(userId: string, id: string): Promise<QuizRow> {
  const row = await findQuizForUser(userId, id);
  if (!row) throw new AppError("vocabulary_quiz.not_found", "Quiz not found", { id });
  return row;
}

/**
 * Picks the words, spends one `review_quiz` unit and saves the quiz as
 * PENDING; a background workflow writes the questions. The learner need not
 * wait: the quiz shows up in their list when it is ready. A failed run gives
 * the unit back.
 */
export async function createQuizForUser(userId: string, input: QuizCreateInput): Promise<QuizSummary> {
  await requirePro(userId);
  if (input.setId && !(await findSetForUser(userId, input.setId))) {
    throw new AppError("vocabulary_set.not_found", "VocabularySet not found", { id: input.setId });
  }

  const candidates = await pickCandidates(userId, input);
  if (candidates.length < QUIZ_MIN_WORDS) {
    throw new AppError("vocabulary_quiz.too_few_words", "Not enough learned words for a quiz", {
      found: candidates.length,
    });
  }
  const words = assignTypes(shuffle(candidates).slice(0, input.size));
  await consumeQuota(userId, "review_quiz");

  const id = await insertQuiz({ userId, setId: input.setId, filters: input.filters, words });
  await launchQuizJob(userId, id);
  return toSummary(await requireQuiz(userId, id));
}

/**
 * Twice the size, then a random pick, so repeated quizzes vary. "smart" takes
 * the weakest words first and fills up with learned ones.
 */
async function pickCandidates(userId: string, input: QuizCreateInput) {
  const { timezone } = await loadStudyUser(userId);
  const startOfDay = startOfDayInTimeZone(new Date(), timezone);
  const limit = input.size * 2;
  const list = (filters: WordFilter[]) => listQuizCandidates(userId, filters, input.setId, limit, startOfDay);

  if (!input.filters.includes("smart")) return list(input.filters as WordFilter[]);
  const weak = await list(["today", "fading", "lapsed"]);
  if (weak.length >= input.size) return weak;
  const taken = new Set(weak.map((word) => word.cardId));
  const learned = (await list(["learned"])).filter((word) => !taken.has(word.cardId));
  return [...shuffle(weak), ...shuffle(learned)].slice(0, input.size);
}

/** Runs a FAILED quiz again on the same words, for one more use (the failed one was given back). */
export async function retryQuizForUser(userId: string, id: string): Promise<QuizSummary> {
  await requirePro(userId);
  const row = await requireQuiz(userId, id);
  if (row.status !== "FAILED") throw new AppError("vocabulary_quiz.not_ready", "Only a failed quiz is retried", { id });
  await consumeQuota(userId, "review_quiz");
  // Another request requeued it first: that run carries its own use.
  if (await requeueQuiz(userId, id)) await launchQuizJob(userId, id);
  else await refundQuota(userId, "review_quiz");
  return toSummary(await requireQuiz(userId, id));
}

function launchQuizJob(userId: string, quizId: string) {
  return launchAiJob(
    { kind: "QUIZ", entityId: quizId, userId, quotaFeature: "review_quiz" },
    (jobId) => start(quizGenerationWorkflow, [{ quizId, jobId }]),
    () => finishQuiz(quizId, { status: "FAILED" }),
  );
}

export async function listQuizzesForUserSummary(userId: string): Promise<QuizSummary[]> {
  // finishQuiz only moves a PENDING quiz, so a finished one keeps its result.
  for (const quizId of await failStaleAiJobs(userId, "QUIZ")) await finishQuiz(quizId, { status: "FAILED" });
  return (await listQuizzesForUser(userId, LIST_LIMIT)).map(toSummary);
}

/**
 * The quiz with its questions once ready. The answers go to the client: the
 * quiz is self-study, and peeking only cheats the learner.
 */
export async function getQuizForUser(userId: string, id: string): Promise<QuizDetail> {
  return toDetail(await requireQuiz(userId, id));
}

/** Saves the answers so far, so the learner can stop and resume later. */
export async function saveQuizProgressForUser(userId: string, id: string, input: QuizProgressInput): Promise<void> {
  const row = await requireQuiz(userId, id);
  const questions = questionsOf(row);
  if (!questions) throw new AppError("vocabulary_quiz.not_ready", "The quiz is not ready", { id });
  await updateQuizProgress(userId, id, { answers: input.answers.slice(0, questions.length) });
}

/**
 * Sends the words the user missed back to relearning: each is graded Again,
 * the same as in a study session. Only cards of this quiz count, and only a
 * REVIEW card not already graded today is touched, so a quiz never grades a
 * word twice in a day.
 */
export async function applyQuizForUser(userId: string, id: string, input: QuizApplyInput): Promise<QuizApplyResponse> {
  const questions = questionsOf(await requireQuiz(userId, id));
  if (!questions) throw new AppError("vocabulary_quiz.not_ready", "The quiz is not ready", { id });
  const inQuiz = new Set(questions.map((q) => q.cardId));

  const { timezone } = await loadStudyUser(userId);
  const startOfDay = startOfDayInTimeZone(new Date(), timezone);
  const result: QuizApplyResponse = { relearning: [], skipped: [] };

  for (const { cardId, clientReviewId } of input.items) {
    const card = inQuiz.has(cardId) ? await findCardForUser(userId, cardId) : null;
    if (!card) {
      result.skipped.push({ cardId, reason: "not_found" });
    } else if (card.status !== "REVIEW") {
      result.skipped.push({ cardId, reason: "not_review" });
    } else if (card.lastReviewAt && card.lastReviewAt >= startOfDay) {
      result.skipped.push({ cardId, reason: "reviewed_today" });
    } else {
      await applyRating(userId, null, { cardId, rating: "AGAIN", clientReviewId });
      result.relearning.push(cardId);
    }
  }
  await markQuizApplied(userId, id);
  return result;
}
