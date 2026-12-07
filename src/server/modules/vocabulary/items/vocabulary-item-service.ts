import { pool, withTransaction, type Queryable } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { lockUser } from "@/server/modules/user-settings";
import { canCloze, type NoteType } from "@/shared/vocabulary/note-type";
import type {
  VocabularyCard,
  VocabularyInputParsed,
  VocabularyItem,
  VocabularyUpdateInput,
} from "@/shared/vocabulary/schema";
import { requireOwnedPassage } from "@/server/modules/passage";
import { ensureDefaultSetForUser } from "../default-vocabulary-set";
import { addCards, listCardsForUser, type CardRow } from "../cards/vocabulary-card-repository";
import { findSetForUser, listSetsForUser } from "../sets/vocabulary-set-repository";
import {
  findItemForUser,
  findItemsByTermAndTranslation,
  listVocabularyItemsForUser as listItemRows,
  updateVocabularyItem,
  insertVocabularyItem,
  type VocabularyItemRow,
} from "./vocabulary-item-repository";

const toCard = (card: CardRow): VocabularyCard => ({
  id: card.id,
  ordinal: card.ordinal,
  status: card.status,
  dueAt: card.dueAt,
  lastReviewAt: card.lastReviewAt,
  createdAt: card.createdAt,
  suspended: card.suspended,
  buriedUntil: card.buriedUntil,
  reps: card.reps,
  lapses: card.lapses,
});

/** The words as the API shows them, each with its cards. */
export async function withCards(
  userId: string,
  items: VocabularyItemRow[],
  db: Queryable = pool,
): Promise<VocabularyItem[]> {
  if (items.length === 0) return [];
  const cards = Map.groupBy(
    await listCardsForUser(userId, items.length > 50 ? undefined : items.map((item) => item.id), db),
    (card) => card.itemId,
  );
  return items.map(({ userId: _owner, updatedAt: _updated, ...item }) => ({
    ...item,
    cards: (cards.get(item.id) ?? []).map(toCard),
  }));
}

function clozeNeedsSentence(term: string) {
  return new AppError("vocabulary.cloze_needs_sentence", "A cloze needs a sentence that holds the word", {
    term,
  });
}

/**
 * The note type a word gets: the one asked for, which must fit, or else the
 * deck's default, which falls back to Basic when it does not fit.
 */
export function resolveNoteType(
  word: { term: string; contextSentence?: string | null },
  asked: NoteType | undefined,
  deckDefault: NoteType,
): NoteType {
  const fits = (type: NoteType) => type !== "cloze" || canCloze(word.term, word.contextSentence);
  if (asked) {
    if (!fits(asked)) throw clozeNeedsSentence(word.term);
    return asked;
  }
  return fits(deckDefault) ? deckDefault : "basic";
}

/** Warns, with where the word already is; the client may save again with `allowDuplicate`. */
async function rejectDuplicate(userId: string, term: string, translation: string, tx: Queryable): Promise<void> {
  const matches = await findItemsByTermAndTranslation(userId, term, translation, tx);
  if (matches.length === 0) return;

  const names = new Map((await listSetsForUser(userId, tx)).map((set) => [set.id, set.name]));
  throw new AppError("vocabulary.duplicate", "Term and translation already saved", {
    existing: matches.map((item) => ({
      id: item.id,
      term: item.term,
      translation: item.translation,
      setName: names.get(item.vocabularySetId) ?? "",
    })),
  });
}

export async function storeVocabularyItemForUser(
  userId: string,
  input: VocabularyInputParsed,
): Promise<VocabularyItem> {
  if (input.passageId) await requireOwnedPassage(userId, input.passageId);
  const vocabularySetId = input.vocabularySetId ?? (await ensureDefaultSetForUser(userId));

  return withTransaction(async (tx) => {
    // User row lock: the set stays until the word is in it, and two saves of
    // one word cannot both pass the duplicate check.
    await lockUser(userId, tx);
    const set = await findSetForUser(userId, vocabularySetId, tx);
    if (!set) {
      throw new AppError("vocabulary_set.not_found", "VocabularySet not found", { id: vocabularySetId });
    }
    const noteType = resolveNoteType(input, input.noteType, set.defaultNoteType);
    if (!input.allowDuplicate) await rejectDuplicate(userId, input.term, input.translation, tx);

    const item = await insertVocabularyItem(
      {
        userId,
        term: input.term,
        translation: input.translation,
        sourceLanguage: input.sourceLanguage,
        targetLanguage: input.targetLanguage,
        partofSpeech: input.partofSpeech,
        contextSentence: input.contextSentence ?? null,
        passageId: input.passageId ?? null,
        vocabularySetId,
        noteType,
      },
      tx,
    );
    await addCards([item.id], tx);
    return (await withCards(userId, [item], tx))[0];
  });
}

export async function listVocabularyItemsForUser(userId: string): Promise<VocabularyItem[]> {
  return withCards(userId, await listItemRows(userId));
}

export async function requireItemForUser(userId: string, id: string, db?: Queryable): Promise<VocabularyItem> {
  const item = await findItemForUser(userId, id, db);
  if (!item) throw new AppError("vocabulary.not_found", "VocabularyItem not found", { id });
  return (await withCards(userId, [item], db))[0];
}

/**
 * A word may move to another of the caller's sets. A new note type keeps the
 * word's card and its schedule; only what the card shows changes.
 */
export async function updateVocabularyItemForUser(
  userId: string,
  id: string,
  input: VocabularyUpdateInput,
): Promise<VocabularyItem> {
  return withTransaction(async (tx) => {
    if (input.vocabularySetId) {
      // User row lock: the set stays until the word is in it.
      await lockUser(userId, tx);
      if (!(await findSetForUser(userId, input.vocabularySetId, tx))) {
        throw new AppError("vocabulary_set.not_found", "VocabularySet not found", {
          id: input.vocabularySetId,
        });
      }
    }
    const before = await findItemForUser(userId, id, tx);
    if (!before) throw new AppError("vocabulary.not_found", "VocabularyItem not found", { id });
    const after = { ...before, ...input };
    if (after.noteType === "cloze" && !canCloze(after.term, after.contextSentence)) {
      throw clozeNeedsSentence(after.term);
    }

    const updated = (await updateVocabularyItem(userId, id, input, tx))!;
    return (await withCards(userId, [updated], tx))[0];
  });
}
