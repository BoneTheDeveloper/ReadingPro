import { isUniqueViolation, withTransaction, type Queryable } from "@/server/lib/db";
import { AppError } from "@/server/lib/errors";
import { findUserSettings, lockUser } from "@/server/modules/user-settings";
import type { VocabularyStatus } from "@/shared/enums";
import { consumeQuota } from "@/server/modules/subscription";
import {
  type VocabularySet,
  type VocabularySetGenerateInput,
  type VocabularySetUpdateInput,
  SET_MAX_DEPTH,
  SET_PATH_SEPARATOR,
} from "@/shared/vocabulary/set-schema";
import { toStatusCounts } from "../status-counts";
import { ensureDefaultSetForUser } from "../default-vocabulary-set";
import { startOfDayInTimeZone } from "../fsrs-scheduler";
import {
  countOwnedItems,
  createSet,
  deleteItemsInSets,
  deleteSet,
  findSetForUser,
  listDescendantIds,
  listDueItemIdsInSet,
  listItemsInSets,
  listNewItemIdsInSet,
  listSetTree,
  moveItemBetweenSets,
  moveItemsToSet,
  updateSet,
  type SetRow,
} from "./vocabulary-set-repository";

/**
 * The user's whole tree: each set with its words (and their schedule), its own
 * counts, the counts of its subtree and the last study date.
 */
async function loadSets(userId: string): Promise<VocabularySet[]> {
  const tree = await listSetTree(userId);
  if (tree.length === 0) return [];

  const [rows, settings] = await Promise.all([
    listItemsInSets(userId, tree.map((s) => s.id)),
    findUserSettings(userId),
  ]);

  const now = new Date();
  const today = startOfDayInTimeZone(now, settings?.timezone ?? "UTC");
  const rowsBySet = Map.groupBy(rows, (row) => row.vocabularySetId);

  const sets = tree.map((set): VocabularySet => {
    const items = rowsBySet.get(set.id) ?? [];

    const byStatus = new Map<VocabularyStatus, number>();
    let lastStudiedAt: Date | null = null;
    let dueCount = 0;
    for (const item of items) {
      byStatus.set(item.status, (byStatus.get(item.status) ?? 0) + 1);
      if (item.status !== "NEW" && item.dueAt <= now) dueCount++;
      if (item.lastReviewAt && (!lastStudiedAt || item.lastReviewAt > lastStudiedAt)) {
        lastStudiedAt = item.lastReviewAt;
      }
    }
    const progress = toStatusCounts([...byStatus].map(([status, count]) => ({ status, count })));

    return {
      ...set,
      lastStudiedAt,
      studiedToday: lastStudiedAt !== null && lastStudiedAt >= today,
      itemCount: items.length,
      progress,
      dueCount,
      totals: { ...progress, due: dueCount },
      items,
    };
  });

  // Depth-first order puts every set after its parent, so walking backwards
  // finishes each subtree before it is added to the one above.
  const byId = new Map(sets.map((set) => [set.id, set]));
  for (const set of sets.toReversed()) {
    const parent = set.parentId ? byId.get(set.parentId) : undefined;
    if (!parent) continue;
    for (const key of ["new", "learning", "review", "relearning", "due"] as const) {
      parent.totals[key] += set.totals[key];
    }
  }
  return sets;
}

function setNotFound(id: string) {
  return new AppError("vocabulary_set.not_found", "VocabularySet not found", { id });
}

/** Levels in a path: "A::B" is two. */
const depthOf = (path: string) => path.split(SET_PATH_SEPARATOR).length;

/** Throws when a subtree `height` levels tall would not fit under `parentId`. */
async function requireRoomUnder(userId: string, parentId: string, height: number, db: Queryable): Promise<void> {
  const parent = (await listSetTree(userId, db)).find((set) => set.id === parentId);
  if (!parent) throw setNotFound(parentId);
  if (depthOf(parent.path) + height > SET_MAX_DEPTH) {
    throw new AppError("vocabulary_set.too_deep", "Sets cannot nest this deep", { parentId });
  }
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
  input: { name: string; itemIds: string[]; parentId?: string },
): Promise<VocabularySet> {
  const itemIds = await requireItemsForUser(userId, input.itemIds);
  try {
    const set = await withTransaction(async (tx) => {
      // User row lock: the parent cannot be moved or deleted meanwhile.
      await lockUser(userId, tx);
      if (input.parentId) await requireRoomUnder(userId, input.parentId, 1, tx);
      const created = await createSet(userId, input.name, input.parentId ?? null, tx);
      await moveItemsToSet(userId, itemIds, created.id, tx);
      return created;
    });
    return getVocabularySetForUser(userId, set.id);
  } catch (error) {
    if (isUniqueViolation(error)) throw nameTaken(input.name);
    throw error;
  }
}

/**
 * A generated set is an ordinary set filled from the default set: due words
 * first, then new words, up to `size`. Words the user filed elsewhere stay put.
 */
export async function generateVocabularySetForUser(
  user: { id: string; tier?: string | null },
  input: VocabularySetGenerateInput,
): Promise<VocabularySet> {
  // Free has no allowance, so this throws plan.pro_required there.
  await consumeQuota(user.id, "set_generate");

  const defaultSetId = await ensureDefaultSetForUser(user.id);

  const due = await listDueItemIdsInSet(user.id, defaultSetId, new Date(), input.size);
  const fresh =
    due.length < input.size
      ? await listNewItemIdsInSet(user.id, defaultSetId, input.size - due.length)
      : [];

  return createVocabularySetForUser(user.id, { name: input.name, itemIds: [...due, ...fresh] });
}

/** A set may move anywhere but into its own subtree; the default set stays on top. */
async function requireValidParent(
  userId: string,
  set: SetRow,
  parentId: string,
  db: Queryable,
): Promise<void> {
  if (set.isDefault) {
    throw new AppError("vocabulary_set.default_protected", "The default set cannot be moved", {
      id: set.id,
    });
  }
  await requireSetForUser(userId, parentId, db);
  const subtree = await listDescendantIds(userId, set.id, db);
  if (subtree.includes(parentId)) {
    throw new AppError("vocabulary_set.cycle", "A set cannot be moved into itself", {
      id: set.id,
      parentId,
    });
  }
  // The set moves with everything below it, so its whole height must fit.
  const depths = (await listSetTree(userId, db))
    .filter((other) => subtree.includes(other.id))
    .map((other) => depthOf(other.path));
  await requireRoomUnder(userId, parentId, Math.max(...depths) - Math.min(...depths) + 1, db);
}

export async function updateVocabularySetForUser(
  userId: string,
  id: string,
  input: VocabularySetUpdateInput,
): Promise<VocabularySet> {
  let name = input.name ?? "";
  try {
    await withTransaction(async (tx) => {
      // User row lock: two moves at once must not put two sets inside each other.
      await lockUser(userId, tx);
      const set = await requireSetForUser(userId, id, tx);
      name ||= set.name;
      if (input.parentId) await requireValidParent(userId, set, input.parentId, tx);
      await updateSet(userId, id, input, tx);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw nameTaken(name);
    throw error;
  }
  return getVocabularySetForUser(userId, id);
}

/**
 * Like Anki: deleting a set deletes the sets below it and all of their words.
 * Returns how many words were removed.
 */
export async function deleteVocabularySetForUser(userId: string, id: string): Promise<number> {
  return withTransaction(async (tx) => {
    await lockUser(userId, tx);
    const set = await requireSetForUser(userId, id, tx);
    if (set.isDefault) {
      throw new AppError("vocabulary_set.default_protected", "The default set cannot be deleted", {
        id,
      });
    }
    const subtree = await listDescendantIds(userId, id, tx);
    const deletedWords = await deleteItemsInSets(userId, subtree, tx);
    await deleteSet(userId, id, tx);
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
