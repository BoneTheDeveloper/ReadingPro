import { withTransaction, type Queryable } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { lockUser } from "@/server/modules/user-settings";
import type {
  VocabularyInputParsed,
  VocabularyItem,
  VocabularyStats,
  VocabularyUpdateInput,
} from "@/shared/vocabulary/schema";
import { requireOwnedPassage } from "@/server/modules/passage";
import { ensureDefaultSetForUser } from "../default-vocabulary-set";
import { findSetForUser, listSetTree } from "../sets/vocabulary-set-repository";
import { toStatusCounts } from "../status-counts";
import {
  countVocabularyItemsByStatus,
  deleteVocabularyItem,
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

  const paths = new Map((await listSetTree(userId, tx)).map((set) => [set.id, set.path]));
  throw new AppError("vocabulary.duplicate", "Term and translation already saved", {
    existing: matches.map((item) => ({
      id: item.id,
      term: item.term,
      translation: item.translation,
      setPath: paths.get(item.vocabularySetId) ?? "",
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

export async function deleteVocabularyItemForUser(userId: string, id: string): Promise<void> {
  const deleted = await deleteVocabularyItem(userId, id);
  if (!deleted) throw new AppError("vocabulary.not_found", "VocabularyItem not found", { id });
}

export async function updateVocabularyItemForUser(
  userId: string,
  id: string,
  input: VocabularyUpdateInput,
): Promise<VocabularyItem> {
  const updated = await updateVocabularyItem(userId, id, {
    term: input.term,
    translation: input.translation,
    partofSpeech: input.partofSpeech,
  });
  if (!updated) throw new AppError("vocabulary.not_found", "VocabularyItem not found", { id });
  return updated;
}

export async function listVocabularyStatsForUser(userId: string): Promise<VocabularyStats> {
  const counts = toStatusCounts(await countVocabularyItemsByStatus(userId));

  return {
    ...counts,
    total: counts.new + counts.learning + counts.review + counts.relearning,
  };
}
