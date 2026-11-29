import { withTransaction, type Queryable } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { lockUser } from "@/server/modules/user-settings";
import type {
  VocabularyInputParsed,
  VocabularyItem,
  VocabularyUpdateInput,
} from "@/shared/vocabulary/schema";
import { requireOwnedPassage } from "@/server/modules/passage";
import { ensureDefaultSetForUser } from "../default-vocabulary-set";
import { findSetForUser, listSetsForUser } from "../sets/vocabulary-set-repository";
import {
  findItemsByTermAndTranslation,
  listVocabularyItemsForUser as listItemRows,
  updateVocabularyItem,
  insertVocabularyItem,
  type VocabularyItemRow,
} from "./vocabulary-item-repository";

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
): Promise<VocabularyItemRow> {
  if (input.passageId) await requireOwnedPassage(userId, input.passageId);
  const vocabularySetId = input.vocabularySetId ?? (await ensureDefaultSetForUser(userId));

  return withTransaction(async (tx) => {
    // User row lock: the set stays until the word is in it, and two saves of
    // one word cannot both pass the duplicate check.
    await lockUser(userId, tx);
    if (!(await findSetForUser(userId, vocabularySetId, tx))) {
      throw new AppError("vocabulary_set.not_found", "VocabularySet not found", { id: vocabularySetId });
    }
    if (!input.allowDuplicate) await rejectDuplicate(userId, input.term, input.translation, tx);

    return insertVocabularyItem(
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
      },
      tx,
    );
  });
}

export async function listVocabularyItemsForUser(userId: string): Promise<VocabularyItem[]> {
  return listItemRows(userId);
}

/** A word may move to another of the caller's sets. */
export async function updateVocabularyItemForUser(
  userId: string,
  id: string,
  input: VocabularyUpdateInput,
): Promise<VocabularyItem> {
  const updated = await withTransaction(async (tx) => {
    if (input.vocabularySetId) {
      // User row lock: the set stays until the word is in it.
      await lockUser(userId, tx);
      if (!(await findSetForUser(userId, input.vocabularySetId, tx))) {
        throw new AppError("vocabulary_set.not_found", "VocabularySet not found", {
          id: input.vocabularySetId,
        });
      }
    }
    return updateVocabularyItem(userId, id, input, tx);
  });
  if (!updated) throw new AppError("vocabulary.not_found", "VocabularyItem not found", { id });
  return updated;
}
