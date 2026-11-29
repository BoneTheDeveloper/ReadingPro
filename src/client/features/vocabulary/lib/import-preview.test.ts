import { describe, expect, it } from "vitest";
import { VocabularyImportRowSchema } from "@/shared/vocabulary/import-schema";
import { previewImport } from "./import-preview";

const row = (term: string, deckName?: string) =>
  VocabularyImportRowSchema.parse({ term, translation: `${term}-vi`, partofSpeech: "NOUN", deckName });

describe("import preview", () => {
  const rows = [row("old", "IELTS::Unit 1"), row("a", "IELTS::Unit 1"), row("a"), row("b", "Mine")];
  const saved = [{ term: "old", translation: "old-vi" }];

  it("lists the file's decks under their flat names and counts the repeats", () => {
    expect(previewImport(rows, saved, ["Mine"], "skip")).toEqual({
      decks: [
        { name: "IELTS - Unit 1", count: 2, exists: false },
        { name: "Mine", count: 1, exists: true },
      ],
      withoutDeck: 1,
      dupes: 2,
      total: 2,
    });
  });

  it("keeps every row when duplicates are allowed", () => {
    expect(previewImport(rows, saved, [], "allow").total).toBe(4);
  });
});
