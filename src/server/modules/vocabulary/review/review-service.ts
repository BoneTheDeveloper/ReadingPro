import { isUniqueViolation, withTransaction, type Queryable } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import type { ReviewRating } from "@/shared/enums";
import type {
  ReviewCard,
  ReviewDueResponse,
  ReviewRatingInput,
  ReviewRatingResponse,
  ReviewSession,
  ReviewUndoResponse,
} from "@/shared/vocabulary/review-schema";
import { cardTemplate } from "@/shared/vocabulary/note-type";
import { previewNextDue, schedule } from "../fsrs-scheduler";
import { findSetForUser } from "../sets/vocabulary-set-repository";
import {
  lockCardForUser,
  updateCardSchedule,
  type CardRow,
} from "../cards/vocabulary-card-repository";
import {
  createSession,
  decrementCardsReviewed,
  endSession,
  findLogByClientReviewId,
  findSessionForUser,
  findStudyCardForUser,
  incrementCardsReviewed,
  insertReviewLog,
  listDueCards,
  listNewCards,
  lockSessionForUser,
  type StudyCardRow,
} from "./review-repository";
import {
  deleteReviewLog,
  deleteStaleUndos,
  deleteUndo,
  deleteUndosOfSession,
  findLatestUndo,
  findUndoByReviewLog,
  insertUndoSnapshot,
  restoreSnapshot,
  stampUndo,
} from "./review-undo-repository";
import { loadStudyDay, loadStudyUser } from "./study-day";
import { orderQueue } from "./study-queue";

type Scheduler = Awaited<ReturnType<typeof loadStudyUser>>["scheduler"];

function toReviewCard(scheduler: Scheduler, row: StudyCardRow, now: Date): ReviewCard {
  return {
    id: row.id,
    itemId: row.itemId,
    vocabularySetId: row.vocabularySetId,
    noteType: row.noteType,
    template: cardTemplate(row.noteType),
    term: row.term,
    translation: row.translation,
    partofSpeech: row.partofSpeech,
    status: row.status,
    dueAt: row.dueAt,
    scheduledDays: row.scheduledDays,
    contextSentence: row.contextSentence,
    contextTranslation: row.contextTranslation,
    contextGenerated: row.contextGenerated,
    passage: row.passage,
    nextDue: previewNextDue(scheduler, row, now),
  };
}

async function requireSetForUser(userId: string, setId: string): Promise<void> {
  const set = await findSetForUser(userId, setId);
  if (!set) throw new AppError("vocabulary_set.not_found", "VocabularySet not found", { id: setId });
}

/**
 * Today's queue for one set, or for all of them: studied cards that are due and
 * new cards, each within what is left of the user's daily limits. "Today" is
 * the user's local day.
 */
export async function listDueCardsForUser(
  userId: string,
  setId?: string,
): Promise<ReviewDueResponse> {
  if (setId) await requireSetForUser(userId, setId);
  const { user, now, nextMidnight, newAllowance, reviewAllowance } = await loadStudyDay(userId);

  const [due, fresh] = await Promise.all([
    listDueCards(userId, now, nextMidnight, setId ?? null),
    listNewCards(userId, now, setId ?? null, user.newCardOrder, newAllowance),
  ]);
  const learning = due.filter((card) => card.status !== "REVIEW");
  const reviews = due.filter((card) => card.status === "REVIEW").slice(0, reviewAllowance);

  return {
    cards: orderQueue({ learning, reviews, fresh }, user.studyOrder).map((row) =>
      toReviewCard(user.scheduler, row, now),
    ),
    dueCount: learning.length + reviews.length,
    newCount: fresh.length,
  };
}

export async function startReviewSessionForUser(
  userId: string,
  setId?: string,
): Promise<ReviewSession> {
  if (setId) await requireSetForUser(userId, setId);
  await deleteStaleUndos(userId);
  return createSession(userId, setId ?? null);
}

async function currentCard(userId: string, id: string): Promise<ReviewCard> {
  const { scheduler } = await loadStudyUser(userId);
  const row = await findStudyCardForUser(userId, id);
  if (!row) throw new AppError("vocabulary.card_not_found", "VocabularyCard not found", { id });
  return toReviewCard(scheduler, row, new Date());
}

/** Locks an open session of the user until `tx` ends. */
export async function requireOpenSession(
  userId: string,
  sessionId: string,
  tx: Queryable,
): Promise<void> {
  const session = await lockSessionForUser(userId, sessionId, tx);
  if (!session) {
    throw new AppError("review.session_not_found", "ReviewSession not found", { id: sessionId });
  }
  if (session.endedAt) {
    throw new AppError("review.session_ended", "ReviewSession already ended", { id: sessionId });
  }
}

export function cardNotFound(id: string) {
  return new AppError("vocabulary.card_not_found", "VocabularyCard not found", { id });
}

export async function requireLockedCard(userId: string, id: string, tx: Queryable): Promise<CardRow> {
  const card = await lockCardForUser(userId, id, tx);
  if (!card) throw cardNotFound(id);
  return card;
}

type Rating = {
  cardId: string;
  rating: ReviewRating;
  clientReviewId: string;
  durationMs?: number;
};

/**
 * Applies one rating: reschedules the card and logs the state it had before.
 * In a session it is also counted and can be undone, all or nothing. A resent
 * `clientReviewId` changes nothing.
 */
export async function applyRating(
  userId: string,
  sessionId: string | null,
  input: Rating,
): Promise<{ cardId: string; undoId: string | null }> {
  const { scheduler } = await loadStudyUser(userId);

  async function applied() {
    const log = await findLogByClientReviewId(input.clientReviewId);
    if (!log) return null;
    // The id belongs to someone else's rating: answer as if the card did not exist.
    if (log.userId !== userId) throw cardNotFound(input.cardId);
    return { cardId: log.cardId, undoId: await findUndoByReviewLog(log.id) };
  }

  const before = await applied();
  if (before) return before;

  try {
    const undoId = await withTransaction(async (tx) => {
      if (sessionId) await requireOpenSession(userId, sessionId, tx);
      const card = await requireLockedCard(userId, input.cardId, tx);

      const now = new Date();
      const { next, elapsedDays } = schedule(scheduler, card, input.rating, now);
      const reviewLogId = await insertReviewLog(
        {
          userId,
          cardId: card.id,
          sessionId,
          clientReviewId: input.clientReviewId,
          rating: input.rating,
          status: card.status,
          dueAt: card.dueAt,
          stability: card.stability,
          difficulty: card.difficulty,
          learningSteps: card.learningSteps,
          elapsedDays,
          scheduledDays: next.scheduledDays,
          durationMs: input.durationMs ?? null,
          reviewedAt: now,
        },
        tx,
      );
      const undo = sessionId
        ? await insertUndoSnapshot(
            { sessionId, userId, cardId: card.id, action: "rate", reviewLogId },
            tx,
          )
        : null;
      await updateCardSchedule(card.id, next, tx);
      if (undo) await stampUndo(undo, tx);
      if (sessionId) await incrementCardsReviewed(sessionId, tx);
      return undo;
    });
    return { cardId: input.cardId, undoId };
  } catch (error) {
    // Two copies of the same request raced; the other one applied the rating.
    if (!isUniqueViolation(error)) throw error;
    const other = await applied();
    if (!other) throw error;
    return other;
  }
}

export async function rateCardForUser(
  userId: string,
  sessionId: string,
  input: ReviewRatingInput,
): Promise<ReviewRatingResponse> {
  const { cardId, undoId } = await applyRating(userId, sessionId, input);
  return { card: await currentCard(userId, cardId), undoId };
}

/**
 * Takes back the newest action of the session. Only that one, so a repeated
 * request cannot take back two, and only while the card is as the action left it.
 */
export async function undoForUser(
  userId: string,
  sessionId: string,
  undoId: string,
): Promise<ReviewUndoResponse> {
  const entry = await withTransaction(async (tx) => {
    await requireOpenSession(userId, sessionId, tx);
    const latest = await findLatestUndo(sessionId, tx);
    if (latest?.id !== undoId) {
      throw new AppError("review.undo_stale", "Not the newest action of the session", { undoId });
    }
    if (!(await restoreSnapshot(latest, tx))) {
      throw new AppError("review.undo_conflict", "The card changed since the action", { undoId });
    }
    if (latest.action === "rate" && latest.reviewLogId) {
      await deleteReviewLog(latest.reviewLogId, tx);
      await decrementCardsReviewed(sessionId, tx);
    }
    await deleteUndo(latest.id, tx);
    return latest;
  });
  return { card: await currentCard(userId, entry.cardId), action: entry.action };
}

export async function endReviewSessionForUser(
  userId: string,
  sessionId: string,
): Promise<ReviewSession> {
  const session = await findSessionForUser(userId, sessionId);
  if (session?.endedAt) return session;
  const ended = session && (await endSession(userId, sessionId, new Date()));
  if (!ended) {
    throw new AppError("review.session_not_found", "ReviewSession not found", { id: sessionId });
  }
  await deleteUndosOfSession(sessionId);
  return ended;
}
