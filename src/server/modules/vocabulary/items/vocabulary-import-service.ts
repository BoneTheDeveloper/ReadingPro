import { withTransaction, type Queryable } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { lockUser } from "@/server/modules/user-settings";
import type { VocabularyImportInput, VocabularyImportResult } from "@/shared/vocabulary/import-schema";
import { SET_PATH_SEPARATOR } from "@/shared/vocabulary/set-schema";
import { ensureDefaultSetForUser } from "../default-vocabulary-set";
import { findOrCreateSet, findSetForUser } from "../sets/vocabulary-set-repository";
import { insertVocabularyItems, listTermTranslationPairs } from "./vocabulary-item-repository";

const pairKey = (row: { term: string; translation: string }) => JSON.stringify([row.term, row.translation]);

/** Walks "A::B::C", making the missing sets; records the paths it made. */
async function resolveDeck(
  userId: string,
  path: string,
  known: Map<string, string>,
  created: string[],
  tx: Queryable,
): Promise<string> {
  let parentId: string | null = null;
  const walked: string[] = [];
  for (const name of path.split(SET_PATH_SEPARATOR)) {
    walked.push(name);
    const current = walked.join(SET_PATH_SEPARATOR);
    let id = known.get(current);
    if (!id) {
      const set: { id: string; created: boolean } = await findOrCreateSet(userId, name, parentId, tx);
      id = set.id;
      known.set(current, id);
      if (set.created) created.push(current);
    }
    parentId = id;
  }
  return parentId!;
}

/**
 * Saves the rows as new words in one transaction. Rows go to their deck path,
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
      const vocabularySetId = row.deckPath
        ? await resolveDeck(userId, row.deckPath, known, decksCreated, tx)
        : fallbackId;
      filed.push({ ...row, contextSentence: row.contextSentence ?? null, vocabularySetId });
    }
    await insertVocabularyItems(userId, filed, tx);

    return { created: filed.length, skippedDuplicates: input.rows.length - filed.length, decksCreated };
  });
}
