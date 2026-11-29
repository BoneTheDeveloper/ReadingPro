import { withTransaction } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { lockUser } from "@/server/modules/user-settings";
import type { VocabularyImportInput, VocabularyImportResult } from "@/shared/vocabulary/import-schema";
import { ensureDefaultSetForUser } from "../default-vocabulary-set";
import { findOrCreateSet, findSetForUser } from "../sets/vocabulary-set-repository";
import { insertVocabularyItems, listTermTranslationPairs } from "./vocabulary-item-repository";

const pairKey = (row: { term: string; translation: string }) => JSON.stringify([row.term, row.translation]);

/**
 * Saves the rows as new words in one transaction. Rows go to their deck,
 * else to `defaultSetId`. With `duplicates: "skip"`, a term and translation the
 * user has already, or saw earlier in the same file, is left out.
 */
export async function importVocabularyForUser(
  userId: string,
  input: VocabularyImportInput,
): Promise<VocabularyImportResult> {
  const fallbackId = input.defaultSetId ?? (await ensureDefaultSetForUser(userId));

  return withTransaction(async (tx) => {
    // User row lock: sets cannot be moved or deleted while rows are filed.
    await lockUser(userId, tx);
    if (!(await findSetForUser(userId, fallbackId, tx))) {
      throw new AppError("vocabulary_set.not_found", "VocabularySet not found", { id: fallbackId });
    }

    let rows = input.rows;
    if (input.duplicates === "skip") {
      const seen = new Set((await listTermTranslationPairs(userId, tx)).map(pairKey));
      rows = rows.filter((row) => {
        const key = pairKey(row);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    // Only rows being saved make sets, so a skipped row leaves no empty one.
    const known = new Map<string, string>();
    const decksCreated: string[] = [];
    const filed = [];
    for (const row of rows) {
      let vocabularySetId = row.deckName ? known.get(row.deckName) : fallbackId;
      if (!vocabularySetId) {
        const set = await findOrCreateSet(userId, row.deckName!, tx);
        vocabularySetId = set.id;
        known.set(row.deckName!, set.id);
        if (set.created) decksCreated.push(row.deckName!);
      }
      filed.push({ ...row, contextSentence: row.contextSentence ?? null, vocabularySetId });
    }
    await insertVocabularyItems(userId, filed, tx);

    return { created: filed.length, skippedDuplicates: input.rows.length - filed.length, decksCreated };
  });
}
