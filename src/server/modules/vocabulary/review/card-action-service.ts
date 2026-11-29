/* What the user does to one card besides rating it. */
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
  deleteVocabularyItem,
  findItemForUser,
  updateCardFlags,
  type VocabularyItemRow,
} from "../items/vocabulary-item-repository";
import { resetToNew, setDueDate } from "./card-schedule-edits";
import { updateCardSchedule } from "./review-repository";
import { applyRating, requireLockedCard, requireOpenSession } from "./review-service";
import { insertUndoSnapshot, stampUndo } from "./review-undo-repository";
import { loadStudyUser } from "./study-day";

function wordNotFound(id: string) {
  return new AppError("vocabulary.not_found", "VocabularyItem not found", { id });
}

async function requireItem(userId: string, id: string): Promise<VocabularyItemRow> {
  const item = await findItemForUser(userId, id);
  if (!item) throw wordNotFound(id);
  return item;
}

/**
 * Runs `change` on the locked card. With a session, keeps what the card was
 * before so the action can be undone.
 */
async function act(
  userId: string,
  id: string,
  action: UndoAction,
  sessionId: string | undefined,
  change: (card: VocabularyItemRow, tx: Queryable) => Promise<void>,
): Promise<CardActionResponse> {
  const undoId = await withTransaction(async (tx) => {
    if (sessionId) await requireOpenSession(userId, sessionId, tx);
    const card = await requireLockedCard(userId, id, tx);
    const undo = sessionId
      ? await insertUndoSnapshot({ sessionId, userId, vocabularyItemId: id, action }, tx)
      : null;
    await change(card, tx);
    if (undo) await stampUndo(undo, tx);
    return undo;
  });
  return { item: await requireItem(userId, id), undoId };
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

/** Removes the word for good, or until the session's undo brings it back. */
export async function deleteCardForUser(
  userId: string,
  id: string,
  sessionId?: string,
): Promise<string | null> {
  return withTransaction(async (tx) => {
    if (sessionId) await requireOpenSession(userId, sessionId, tx);
    await requireLockedCard(userId, id, tx);
    const undo = sessionId
      ? await insertUndoSnapshot({ sessionId, userId, vocabularyItemId: id, action: "delete" }, tx)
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
  await applyRating(userId, null, { ...input, vocabularyItemId: id });
  return { item: await requireItem(userId, id), undoId: null };
}

export async function previewCardForUser(userId: string, id: string): Promise<CardPreviewResponse> {
  const [{ scheduler }, item] = await Promise.all([loadStudyUser(userId), requireItem(userId, id)]);
  return { nextDue: previewNextDue(scheduler, item, new Date()) };
}
