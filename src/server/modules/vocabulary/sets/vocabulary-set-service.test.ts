import { afterEach, describe, expect, it } from "vitest";
import { pool } from "@/server/lib/db";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import { ensureDefaultSetForUser } from "../default-vocabulary-set";
import { storeVocabularyItemForUser } from "../items/vocabulary-item-service";
import {
  addVocabularySetItemsForUser,
  createVocabularySetForUser,
  deleteVocabularySetForUser,
  getVocabularySetForUser,
  listVocabularySetsForUser,
  removeVocabularySetItemForUser,
  updateVocabularySetForUser,
} from "./vocabulary-set-service";

const userIds: string[] = [];
afterEach(() => deleteTestUsers(userIds));

async function newUser(tier: "FREE" | "PRO" = "FREE") {
  const id = await createTestUser({ tier });
  userIds.push(id);
  return id;
}

async function saveWords(userId: string, terms: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const term of terms) {
    const item = await storeVocabularyItemForUser(userId, {
      term,
      translation: `${term}-vi`,
      sourceLanguage: "en",
      targetLanguage: "vi",
      partofSpeech: "NOUN",
    });
    ids.push(item.id);
  }
  return ids;
}

async function setIdOf(itemId: string): Promise<string> {
  const { rows } = await pool.query<{ setId: string }>(
    `SELECT "vocabularySetId" AS "setId" FROM "VocabularyItem" WHERE "id" = $1`,
    [itemId],
  );
  return rows[0].setId;
}

describe("vocabulary set service", () => {
  it("creates one default set under concurrent first requests", async () => {
    const userId = await newUser();

    const ids = await Promise.all(Array.from({ length: 5 }, () => ensureDefaultSetForUser(userId)));

    expect(new Set(ids).size).toBe(1);
    const { rows } = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS "count" FROM "VocabularySet" WHERE "userId" = $1 AND "isDefault"`,
      [userId],
    );
    expect(rows[0].count).toBe(1);
  });

  it("makes an existing set with the default name the default set", async () => {
    const userId = await newUser();
    const named = await createVocabularySetForUser(userId, { name: "Mặc định", itemIds: [] });

    expect(await ensureDefaultSetForUser(userId)).toBe(named.id);
  });

  it("creates a set and moves the given words into it", async () => {
    const userId = await newUser();
    const [a, b, c] = await saveWords(userId, ["a", "b", "c"]);

    const set = await createVocabularySetForUser(userId, { name: "Mine", itemIds: [a, b, a] });

    expect(set).toMatchObject({ name: "Mine", isDefault: false, itemCount: 2, today: { new: 2, learning: 0, due: 0 } });
    expect(set.progress).toEqual({ new: 2, learning: 0, review: 0, relearning: 0 });
    expect(await setIdOf(a)).toBe(set.id);
    expect(await setIdOf(c)).toBe(await ensureDefaultSetForUser(userId));
  });

  it("rejects another user's words when creating a set", async () => {
    const [userId, otherId] = [await newUser(), await newUser()];
    const [theirs] = await saveWords(otherId, ["z"]);

    await expect(
      createVocabularySetForUser(userId, { name: "Stolen", itemIds: [theirs] }),
    ).rejects.toMatchObject({ reason: "vocabulary.not_found" });
  });

  it("rejects a duplicate set name on create and rename", async () => {
    const userId = await newUser();
    await createVocabularySetForUser(userId, { name: "Taken", itemIds: [] });
    const other = await createVocabularySetForUser(userId, { name: "Other", itemIds: [] });

    await expect(createVocabularySetForUser(userId, { name: "Taken", itemIds: [] })).rejects.toMatchObject({
      reason: "vocabulary_set.name_taken",
    });
    await expect(updateVocabularySetForUser(userId, other.id, { name: "Taken" })).rejects.toMatchObject({
      reason: "vocabulary_set.name_taken",
    });
  });

  it("counts what waits today, within the daily limits and without suspended words", async () => {
    const userId = await newUser();
    const [a, b, c, d, e] = await saveWords(userId, ["a", "b", "c", "d", "e"]);
    const set = await createVocabularySetForUser(userId, { name: "S", itemIds: [a, b, c, d, e] });
    await pool.query(`UPDATE "User" SET "dailyNewLimit" = 1 WHERE "id" = $1`, [userId]);
    await pool.query(
      `UPDATE "VocabularyCard" SET "status" = 'REVIEW', "dueAt" = now() - interval '1 day' WHERE "itemId" = $1`,
      [c],
    );
    await pool.query(`UPDATE "VocabularyCard" SET "suspended" = true WHERE "itemId" = $1`, [d]);
    await pool.query(`UPDATE "VocabularyCard" SET "buriedUntil" = now() + interval '1 hour' WHERE "itemId" = $1`, [e]);

    const result = await getVocabularySetForUser(userId, set.id);

    expect(result.today).toEqual({ new: 1, learning: 0, due: 1 });
    expect(result.itemCount).toBe(5);
    expect(result.progress).toEqual({ new: 4, learning: 0, review: 1, relearning: 0 });
  });

  it("renames only the caller's own set", async () => {
    const [userId, otherId] = [await newUser(), await newUser()];
    const set = await createVocabularySetForUser(userId, { name: "Before", itemIds: [] });

    expect((await updateVocabularySetForUser(userId, set.id, { name: "After" })).set).toMatchObject({ name: "After" });
    await expect(updateVocabularySetForUser(otherId, set.id, { name: "Stolen" })).rejects.toMatchObject({
      reason: "vocabulary_set.not_found",
    });
  });

  it("deletes a set with its words", async () => {
    const userId = await newUser();
    const [a, b, kept] = await saveWords(userId, ["a", "b", "kept"]);
    const defaultSetId = await ensureDefaultSetForUser(userId);
    const set = await createVocabularySetForUser(userId, { name: "Temp", itemIds: [a, b] });

    expect(await deleteVocabularySetForUser(userId, set.id)).toBe(2);

    const sets = await listVocabularySetsForUser(userId);
    expect(sets.map((s) => s.id)).toEqual([defaultSetId]);
    expect(sets[0].items.map((i) => i.id)).toEqual([kept]);
  });

  it("gives the default role to the oldest other set when the default set is deleted", async () => {
    const userId = await newUser();
    const defaultSetId = await ensureDefaultSetForUser(userId);
    const older = await createVocabularySetForUser(userId, { name: "Zulu", itemIds: [] });
    await createVocabularySetForUser(userId, { name: "Alpha", itemIds: [] });

    await deleteVocabularySetForUser(userId, defaultSetId);

    const sets = await listVocabularySetsForUser(userId);
    expect(sets.map((s) => [s.name, s.isDefault])).toEqual([
      ["Zulu", true],
      ["Alpha", false],
    ]);
    const [word] = await saveWords(userId, ["later"]);
    expect(await setIdOf(word)).toBe(older.id);
  });

  it("makes an empty default set when the only set is deleted", async () => {
    const userId = await newUser();
    await saveWords(userId, ["gone"]);
    const first = await ensureDefaultSetForUser(userId);

    expect(await deleteVocabularySetForUser(userId, first)).toBe(1);

    // Read the table: listing would create the set by itself.
    const { rows } = await pool.query(
      `SELECT "id", "name", "isDefault" FROM "VocabularySet" WHERE "userId" = $1`,
      [userId],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Mặc định", isDefault: true });
    expect(rows[0].id).not.toBe(first);
    expect((await listVocabularySetsForUser(userId))[0].itemCount).toBe(0);
  });

  it("adds words to a set and removes one back to the default set", async () => {
    const userId = await newUser();
    const [a, b] = await saveWords(userId, ["a", "b"]);
    const set = await createVocabularySetForUser(userId, { name: "S", itemIds: [] });

    await addVocabularySetItemsForUser(userId, set.id, [a, b]);
    expect((await getVocabularySetForUser(userId, set.id)).itemCount).toBe(2);

    await removeVocabularySetItemForUser(userId, set.id, a);
    expect(await setIdOf(a)).toBe(await ensureDefaultSetForUser(userId));
    expect(await setIdOf(b)).toBe(set.id);
  });

  it("lists the default set first with its words and today's study state", async () => {
    const userId = await newUser();
    const [a] = await saveWords(userId, ["a"]);
    await createVocabularySetForUser(userId, { name: "Empty", itemIds: [] });
    await pool.query(`UPDATE "VocabularyCard" SET "lastReviewAt" = now() WHERE "itemId" = $1`, [a]);

    const sets = await listVocabularySetsForUser(userId);

    expect(sets.map((s) => s.name)).toEqual(["Mặc định", "Empty"]);
    expect(sets[0]).toMatchObject({ isDefault: true, itemCount: 1, studiedToday: true });
    expect(sets[0].items[0].id).toBe(a);
    expect(sets[1]).toMatchObject({ itemCount: 0, lastStudiedAt: null, studiedToday: false });
  });
});
