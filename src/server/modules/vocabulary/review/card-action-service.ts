/* What the user does to one card besides rating it, and deleting a word. */
import { withTransaction, type Queryable } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import type { UndoAction } from "@/shared/vocabulary/review-schema";
import type {
  CardActionResponse,
  CardDueInput,
  CardGradeInput,
  CardPreviewResponse,
  CardResetInput,
  CardSuspendInput,
} from "@/shared/vocabulary/card-action-schema";
import { nextMidnightInTimeZone, previewNextDue } from "../fsrs-scheduler";
import {
  findCardForUser,
  updateCardFlags,
  updateCardSchedule,
  type CardRow,
} from "../cards/vocabulary-card-repository";
import { deleteVocabularyItem, findItemForUser } from "../items/vocabulary-item-repository";
import { requireItemForUser } from "../items/vocabulary-item-service";
import { resetToNew, setDueDate } from "./card-schedule-edits";
import { applyRating, cardNotFound, requireLockedCard, requireOpenSession } from "./review-service";
import { insertDeleteSnapshot, insertUndoSnapshot, stampUndo } from "./review-undo-repository";
import { loadStudyUser } from "./study-day";

/**
 * Runs `change` on the locked card. With a session, keeps what the card was
 * before so the action can be undone. Answers with the card's word.
 */
async function act(
  userId: string,
  cardId: string,
  action: Exclude<UndoAction, "delete">,
  sessionId: string | undefined,
  change: (card: CardRow, tx: Queryable) => Promise<void>,
): Promise<CardActionResponse> {
  const { undoId, itemId } = await withTransaction(async (tx) => {
    if (sessionId) await requireOpenSession(userId, sessionId, tx);
    const card = await requireLockedCard(userId, cardId, tx);
    const undo = sessionId ? await insertUndoSnapshot({ sessionId, userId, cardId, action }, tx) : null;
    await change(card, tx);
    if (undo) await stampUndo(undo, tx);
    return { undoId: undo, itemId: card.itemId };
  });
  return { item: await requireItemForUser(userId, itemId), undoId };
}

export async function setCardDueForUser(
  userId: string,
  id: string,
  { days, sessionId }: CardDueInput,
) {
  const { scheduler } = await loadStudyUser(userId);
  return act(userId, id, "due", sessionId, async (card, tx) => {
    await updateCardSchedule(id, setDueDate(card, days, new Date(), scheduler), tx);
  });
}

export async function resetCardForUser(
  userId: string,
  id: string,
  { restorePosition, resetCounts, sessionId }: CardResetInput,
) {
  return act(userId, id, "reset", sessionId, async (card, tx) => {
    const now = new Date();
    await updateCardSchedule(id, resetToNew(card, { resetCounts }, now), tx);
    await updateCardFlags(id, { requeuedAt: restorePosition ? null : now }, tx);
  });
}

export async function suspendCardForUser(
  userId: string,
  id: string,
  { suspended, sessionId }: CardSuspendInput,
) {
  return act(userId, id, "suspend", sessionId, async (_card, tx) => {
    await updateCardFlags(id, { suspended }, tx);
  });
}

/** Hides the card until the user's next local day. */
export async function buryCardForUser(userId: string, id: string, sessionId?: string) {
  const { timezone } = await loadStudyUser(userId);
  return act(userId, id, "bury", sessionId, async (_card, tx) => {
    await updateCardFlags(id, { buriedUntil: nextMidnightInTimeZone(new Date(), timezone) }, tx);
  });
}

/**
 * Removes the word and all its cards for good, or until the session's undo
 * brings them back; undoing shows `cardId` again.
 */
export async function deleteWordForUser(
  userId: string,
  id: string,
  { sessionId, cardId }: { sessionId?: string; cardId?: string },
): Promise<string | null> {
  return withTransaction(async (tx) => {
    if (sessionId) await requireOpenSession(userId, sessionId, tx);
    if (!(await findItemForUser(userId, id, tx))) {
      throw new AppError("vocabulary.not_found", "VocabularyItem not found", { id });
    }
    const undo = sessionId
      ? await insertDeleteSnapshot({ sessionId, userId, itemId: id, cardId }, tx)
      : null;
    await deleteVocabularyItem(userId, id, tx);
    return undo;
  });
}

/** A rating given outside a study session; it still counts toward today. */
export async function gradeCardForUser(
  userId: string,
  id: string,
  input: CardGradeInput,
): Promise<CardActionResponse> {
  await applyRating(userId, null, { ...input, cardId: id });
  const card = await findCardForUser(userId, id);
  if (!card) throw cardNotFound(id);
  return { item: await requireItemForUser(userId, card.itemId), undoId: null };
}

export async function previewCardForUser(userId: string, id: string): Promise<CardPreviewResponse> {
  const [{ scheduler }, card] = await Promise.all([loadStudyUser(userId), findCardForUser(userId, id)]);
  if (!card) throw cardNotFound(id);
  return { nextDue: previewNextDue(scheduler, card, new Date()) };
}
