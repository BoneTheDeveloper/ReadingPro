import { isUniqueViolation, withTransaction, type Queryable } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { lockUser } from "@/server/modules/user-settings";
import type { VocabularyStatus } from "@/shared/enums";
import type { VocabularySet, VocabularySetUpdateInput } from "@/shared/vocabulary/set-schema";
import { toStatusCounts } from "../status-counts";
import { DEFAULT_SET_NAME, ensureDefaultSetForUser } from "../default-vocabulary-set";
import { startOfDayInTimeZone } from "../fsrs-scheduler";
import { loadStudyDay } from "../review/study-day";
import { bucketOf } from "../review/study-queue";
import {
  countOwnedItems,
  createSet,
  deleteItemsInSets,
  deleteSet,
  findSetForUser,
  listItemsInSets,
  listSetsForUser,
  moveItemBetweenSets,
  moveItemsToSet,
  promoteOldestSet,
  renameSet,
  upsertDefaultSet,
  type SetRow,
} from "./vocabulary-set-repository";

/**
 * The user's sets, each with its words (and their schedule), status counts,
 * what waits today and the last study date.
 */
async function loadSets(userId: string): Promise<VocabularySet[]> {
  const sets = await listSetsForUser(userId);
  if (sets.length === 0) return [];

  const [rows, day] = await Promise.all([
    listItemsInSets(userId, sets.map((s) => s.id)),
    loadStudyDay(userId),
  ]);
  const midnight = startOfDayInTimeZone(day.now, day.user.timezone);
  const rowsBySet = Map.groupBy(rows, (row) => row.vocabularySetId);

  return sets.map((set): VocabularySet => {
    const items = rowsBySet.get(set.id) ?? [];

    const byStatus = new Map<VocabularyStatus, number>();
    const waiting = { new: 0, learning: 0, due: 0 };
    let lastStudiedAt: Date | null = null;
    for (const item of items) {
      byStatus.set(item.status, (byStatus.get(item.status) ?? 0) + 1);
      const bucket = bucketOf(item, day.now, day.nextMidnight);
      if (bucket) waiting[bucket]++;
      if (item.lastReviewAt && (!lastStudiedAt || item.lastReviewAt > lastStudiedAt)) {
        lastStudiedAt = item.lastReviewAt;
      }
    }

    return {
      ...set,
      lastStudiedAt,
      studiedToday: lastStudiedAt !== null && lastStudiedAt >= midnight,
      itemCount: items.length,
      progress: toStatusCounts([...byStatus].map(([status, count]) => ({ status, count }))),
      // The daily limits are shared by all sets, so each shows what it could still give.
      today: {
        new: Math.min(waiting.new, day.newAllowance),
        learning: waiting.learning,
        due: Math.min(waiting.due, day.reviewAllowance),
      },
      items,
    };
  });
}

function setNotFound(id: string) {
  return new AppError("vocabulary_set.not_found", "VocabularySet not found", { id });
}

async function requireSetForUser(userId: string, id: string, db?: Queryable): Promise<SetRow> {
  const set = await findSetForUser(userId, id, db);
  if (!set) throw setNotFound(id);
  return set;
}

/** Rejects the whole request when any id is not one of the caller's words. */
async function requireItemsForUser(userId: string, itemIds: string[]): Promise<string[]> {
  const unique = [...new Set(itemIds)];
  if (unique.length === 0) return unique;
  const owned = await countOwnedItems(userId, unique);
  if (owned !== unique.length) {
    throw new AppError("vocabulary.not_found", "VocabularyItem not found", { itemIds: unique });
  }
  return unique;
}

function nameTaken(name: string) {
  return new AppError("vocabulary_set.name_taken", "A set with this name already exists", { name });
}

export async function listVocabularySetsForUser(userId: string): Promise<VocabularySet[]> {
  // The default set always exists, so it is listed even before the first save.
  await ensureDefaultSetForUser(userId);
  return loadSets(userId);
}

export async function getVocabularySetForUser(userId: string, id: string): Promise<VocabularySet> {
  const set = (await loadSets(userId)).find((candidate) => candidate.id === id);
  if (!set) throw setNotFound(id);
  return set;
}

/** Creates a set and moves the given words into it, out of the sets they were in. */
export async function createVocabularySetForUser(
  userId: string,
  input: { name: string; itemIds: string[] },
): Promise<VocabularySet> {
  const itemIds = await requireItemsForUser(userId, input.itemIds);
  try {
    const set = await withTransaction(async (tx) => {
      const created = await createSet(userId, input.name, tx);
      await moveItemsToSet(userId, itemIds, created.id, tx);
      return created;
    });
    return getVocabularySetForUser(userId, set.id);
  } catch (error) {
    if (isUniqueViolation(error)) throw nameTaken(input.name);
    throw error;
  }
}

export async function updateVocabularySetForUser(
  userId: string,
  id: string,
  input: VocabularySetUpdateInput,
): Promise<VocabularySet> {
  try {
    if (!(await renameSet(userId, id, input.name))) throw setNotFound(id);
  } catch (error) {
    if (isUniqueViolation(error)) throw nameTaken(input.name);
    throw error;
  }
  return getVocabularySetForUser(userId, id);
}

/**
 * Deleting a set deletes its words. The user is never left without a default
 * set: after deleting it, the oldest other set takes its place, and after
 * deleting the only set an empty one is made. Returns how many words went.
 */
export async function deleteVocabularySetForUser(userId: string, id: string): Promise<number> {
  return withTransaction(async (tx) => {
    await lockUser(userId, tx);
    const set = await requireSetForUser(userId, id, tx);
    const deletedWords = await deleteItemsInSets(userId, [id], tx);
    await deleteSet(userId, id, tx);
    if (set.isDefault && !(await promoteOldestSet(userId, tx))) {
      await upsertDefaultSet(userId, DEFAULT_SET_NAME, tx);
    }
    return deletedWords;
  });
}

/** Moves the words into this set, out of the sets they were in. */
export async function addVocabularySetItemsForUser(
  userId: string,
  id: string,
  itemIds: string[],
): Promise<void> {
  const owned = await requireItemsForUser(userId, itemIds);
  await withTransaction(async (tx) => {
    // User row lock: the set cannot be deleted while words are filed into it.
    await lockUser(userId, tx);
    await requireSetForUser(userId, id, tx);
    await moveItemsToSet(userId, owned, id, tx);
  });
}

/** Moves the word back to the default set; a word is never left without a set. */
export async function removeVocabularySetItemForUser(
  userId: string,
  id: string,
  itemId: string,
): Promise<void> {
  await requireSetForUser(userId, id);
  await moveItemBetweenSets(userId, itemId, id, await ensureDefaultSetForUser(userId));
}
