import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import { VocabularyImportInputSchema, type VocabularyImportRow } from "@/shared/vocabulary/import-schema";
import { createVocabularySetForUser, listVocabularySetsForUser } from "../sets/vocabulary-set-service";
import { importVocabularyForUser } from "./vocabulary-import-service";
import { listVocabularyItemsForUser, storeVocabularyItemForUser } from "./vocabulary-item-service";

const userIds: string[] = [];
afterEach(() => deleteTestUsers(userIds));

async function newUser() {
  const id = await createTestUser();
  userIds.push(id);
  return id;
}

const row = (term: string, deckName?: string) => ({
  term,
  translation: `${term}-vi`,
  partofSpeech: "NOUN" as const,
  deckName,
});

const request = (rows: Array<ReturnType<typeof row> & Partial<VocabularyImportRow>>, extra: { defaultSetId?: string; duplicates?: "skip" | "allow" } = {}) =>
  VocabularyImportInputSchema.parse({ rows, duplicates: "skip", ...extra });

const pathsAndWords = async (userId: string) =>
  (await listVocabularySetsForUser(userId)).map((s) => [s.name, s.items.map((i) => i.term).sort()]);

describe("vocabulary import service", () => {
  it("creates each set once under a flat name, reusing the ones that exist", async () => {
    const userId = await newUser();
    await createVocabularySetForUser(userId, { name: "IELTS", itemIds: [] });

    const result = await importVocabularyForUser(
      userId,
      request([row("a", "IELTS::Unit 1"), row("b", "IELTS :: Unit 1"), row("c", "IELTS::Unit 2"), row("d")]),
    );

    expect(result).toEqual({
      created: 4,
      skippedDuplicates: 0,
      decksCreated: ["IELTS - Unit 1", "IELTS - Unit 2"],
    });
    expect(await pathsAndWords(userId)).toEqual([
      ["Mặc định", ["d"]],
      ["IELTS", []],
      ["IELTS - Unit 1", ["a", "b"]],
      ["IELTS - Unit 2", ["c"]],
    ]);
    const items = await listVocabularyItemsForUser(userId);
    expect(items.every((i) => i.cards.length === 1 && i.cards[0].status === "NEW")).toBe(true);
  });

  it("keeps each row's note type and gives every word one card", async () => {
    const userId = await newUser();

    await importVocabularyForUser(
      userId,
      request([
        { ...row("typed"), noteType: "basic_typing" },
        { ...row("hole"), noteType: "cloze", contextSentence: "A hole in the wall." },
        row("plain"),
      ]),
    );

    const items = await listVocabularyItemsForUser(userId);
    const byTerm = Object.fromEntries(items.map((i) => [i.term, [i.noteType, i.cards.map((c) => c.ordinal)]]));
    expect(byTerm).toEqual({
      typed: ["basic_typing", [0]],
      hole: ["cloze", [0]],
      plain: ["basic", [0]],
    });
  });

  it("skips words saved already or repeated in the file, without making empty sets", async () => {
    const userId = await newUser();
    await storeVocabularyItemForUser(userId, { ...row("old"), sourceLanguage: "en", targetLanguage: "vi" });

    const result = await importVocabularyForUser(
      userId,
      request([
        { ...row("old", "Only duplicates"), term: "OLD" },
        row("new"),
        { ...row("new"), term: "  New " },
      ]),
    );

    expect(result).toEqual({ created: 1, skippedDuplicates: 2, decksCreated: [] });
    expect(await pathsAndWords(userId)).toEqual([["Mặc định", ["new", "old"]]]);
  });

  it("saves duplicates when asked", async () => {
    const userId = await newUser();

    const result = await importVocabularyForUser(userId, request([row("x"), row("x")], { duplicates: "allow" }));

    expect(result).toMatchObject({ created: 2, skippedDuplicates: 0 });
    expect(await listVocabularyItemsForUser(userId)).toHaveLength(2);
  });

  it("files rows without a deck in the chosen set, which must be the caller's", async () => {
    const [userId, otherId] = [await newUser(), await newUser()];
    const mine = await createVocabularySetForUser(userId, { name: "Mine", itemIds: [] });
    const theirs = await createVocabularySetForUser(otherId, { name: "Theirs", itemIds: [] });

    await importVocabularyForUser(userId, request([row("m")], { defaultSetId: mine.id }));
    expect((await listVocabularyItemsForUser(userId))[0].vocabularySetId).toBe(mine.id);

    await expect(
      importVocabularyForUser(userId, request([row("n", "New set")], { defaultSetId: theirs.id })),
    ).rejects.toMatchObject({ reason: "vocabulary_set.not_found" });
    expect(await listVocabularyItemsForUser(userId)).toHaveLength(1);
  });
});
