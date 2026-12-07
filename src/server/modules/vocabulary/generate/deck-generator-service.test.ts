import { generateObject } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/server/lib/db";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import {
  GeneratedDeckConfirmInputSchema,
  GeneratedDeckPreviewSchema,
  type GeneratedDeckPreview,
} from "@/shared/vocabulary/set-schema";
import { listVocabularyItemsForUser, storeVocabularyItemForUser } from "../items/vocabulary-item-service";
import { createVocabularySetForUser, listVocabularySetsForUser } from "../sets/vocabulary-set-service";
import { confirmGeneratedDeckForUser, previewGeneratedDeckForUser } from "./deck-generator-service";

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateObject: vi.fn(),
}));

const userIds: string[] = [];
afterEach(() => deleteTestUsers(userIds));

async function newUser(tier: "FREE" | "PRO" = "PRO") {
  const id = await createTestUser({ tier });
  userIds.push(id);
  return id;
}

async function save(userId: string, term: string, extra: { contextSentence?: string; vocabularySetId?: string } = {}) {
  return storeVocabularyItemForUser(userId, {
    term,
    translation: `${term}-vi`,
    sourceLanguage: "en",
    targetLanguage: "vi",
    partofSpeech: "OTHER",
    ...extra,
  });
}

const model = vi.mocked(generateObject);
const answers = (groups: Array<{ name: string; refs: number[]; example?: (ref: number) => string }>) =>
  model.mockResolvedValue({
    object: {
      words: groups.flatMap((group) =>
        group.refs.map((ref) => ({
          ref,
          group: group.name,
          partofSpeech: "NOUN",
          example: group.example?.(ref) ?? "",
          exampleVi: group.example ? "ví dụ" : "",
        })),
      ),
    },
  } as never);

/** What the client sends back after the user accepts a preview. */
const accept = (preview: GeneratedDeckPreview) =>
  GeneratedDeckConfirmInputSchema.parse({
    parentName: preview.parentName,
    groups: preview.groups.map((group) => ({
      name: group.name,
      items: group.items.map((item) => ({
        id: item.id,
        partofSpeech: item.partofSpeech,
        ...(item.generated && {
          contextSentence: item.contextSentence,
          contextTranslation: item.contextTranslation,
        }),
      })),
    })),
  });

const usedUnits = async (userId: string) =>
  (await pool.query<{ n: number }>(`SELECT COALESCE(SUM("count"), 0)::int AS "n" FROM "UsageCounter" WHERE "userId" = $1`, [userId]))
    .rows[0].n;

beforeEach(() => {
  model.mockReset();
});

describe("deck generator service", () => {
  it("rejects a Free user before the model is called", async () => {
    const userId = await newUser("FREE");
    // Even with too few words, the answer is about the plan.
    await save(userId, "one");

    await expect(previewGeneratedDeckForUser(userId, { parentName: "P", size: 10 })).rejects.toMatchObject({
      reason: "plan.pro_required",
    });
    expect(model).not.toHaveBeenCalled();
  });

  it("needs two words, and spends nothing without them", async () => {
    const userId = await newUser();
    await save(userId, "alone");

    await expect(previewGeneratedDeckForUser(userId, { parentName: "P", size: 10 })).rejects.toMatchObject({
      reason: "vocabulary_set.too_few_words",
    });
    expect(await usedUnits(userId)).toBe(0);
  });

  it("takes due words first, then new ones, from the source set only", async () => {
    const userId = await newUser();
    const source = await createVocabularySetForUser(userId, { name: "Source", itemIds: [] });
    const inSource = { vocabularySetId: source.id };
    const [newOne, , due] = [await save(userId, "n1", inSource), await save(userId, "n2", inSource), await save(userId, "d1", inSource)];
    await save(userId, "elsewhere");
    await pool.query(
      `UPDATE "VocabularyCard" SET "status" = 'REVIEW', "dueAt" = now() - interval '1 day' WHERE "itemId" = $1`,
      [due.id],
    );
    answers([{ name: "G", refs: [1, 2] }]);

    const preview = await previewGeneratedDeckForUser(userId, { parentName: "P", sourceSetId: source.id, size: 2 });

    // What the client will parse.
    expect(GeneratedDeckPreviewSchema.parse(preview)).toEqual(preview);
    expect(preview.groups.flatMap((g) => g.items.map((i) => i.id))).toEqual([due.id, newOne.id]);
    expect(await usedUnits(userId)).toBe(1);
    // A preview saves nothing.
    expect((await listVocabularySetsForUser(userId)).map((s) => s.name)).toEqual(["Mặc định", "Source"]);
  });

  it("reports a model failure as ai.generation_failed and keeps the unit spent", async () => {
    const userId = await newUser();
    await save(userId, "one");
    await save(userId, "two");
    model.mockRejectedValue(new Error("timeout"));

    await expect(previewGeneratedDeckForUser(userId, { parentName: "P", size: 10 })).rejects.toMatchObject({
      reason: "ai.generation_failed",
    });
    expect(await usedUnits(userId)).toBe(1);
  });

  it("files each group into its own set and fills only what was empty", async () => {
    const userId = await newUser();
    await save(userId, "gate");
    const kept = await save(userId, "ticket", { contextSentence: "My ticket is old." });
    answers([
      { name: "Airport", refs: [1], example: () => "Go to the gate." },
      { name: "Papers", refs: [2], example: () => "A new ticket." },
    ]);
    const preview = await previewGeneratedDeckForUser(userId, { parentName: "Travel", size: 10 });

    const sets = await confirmGeneratedDeckForUser(userId, accept(preview));
    // Confirming into the same names again reuses the sets.
    await confirmGeneratedDeckForUser(userId, accept(preview));

    expect(sets.map((s) => [s.name, s.itemCount])).toEqual([
      ["Travel - Airport", 1],
      ["Travel - Papers", 1],
    ]);
    expect((await listVocabularySetsForUser(userId)).map((s) => s.name)).toEqual([
      "Mặc định",
      "Travel - Airport",
      "Travel - Papers",
    ]);
    const items = new Map((await listVocabularyItemsForUser(userId)).map((i) => [i.term, i]));
    expect(items.get("gate")).toMatchObject({
      partofSpeech: "NOUN",
      contextSentence: "Go to the gate.",
      contextTranslation: "ví dụ",
      contextGenerated: true,
    });
    expect(items.get("ticket")).toMatchObject({
      id: kept.id,
      contextSentence: "My ticket is old.",
      contextTranslation: null,
      contextGenerated: false,
    });
  });

  it("does not overwrite a sentence or part of speech added after the preview", async () => {
    const userId = await newUser();
    const item = await save(userId, "gate");
    await pool.query(
      `UPDATE "VocabularyItem" SET "contextSentence" = 'Mine.', "partofSpeech" = 'VERB' WHERE "id" = $1`,
      [item.id],
    );

    await confirmGeneratedDeckForUser(userId, {
      parentName: "P",
      groups: [{ name: "G", items: [{ id: item.id, partofSpeech: "NOUN", contextSentence: "Stale gate." }] }],
    });

    expect((await listVocabularyItemsForUser(userId))[0]).toMatchObject({
      contextSentence: "Mine.",
      partofSpeech: "VERB",
      contextGenerated: false,
    });
  });

  it("rejects another user's word, changing nothing", async () => {
    const [userId, otherId] = [await newUser(), await newUser()];
    const theirs = await save(otherId, "theirs");

    await expect(
      confirmGeneratedDeckForUser(userId, {
        parentName: "P",
        groups: [{ name: "G", items: [{ id: theirs.id, partofSpeech: "NOUN" }] }],
      }),
    ).rejects.toMatchObject({ reason: "vocabulary.not_found" });
    expect((await listVocabularySetsForUser(userId)).map((s) => s.name)).toEqual(["Mặc định"]);
  });
});
