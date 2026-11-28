import { describe, expect, it } from "vitest";
import type { VocabularyItem } from "@/shared/vocabulary/schema";
import { filterItems } from "./filter-items";

const item = (term: string, translation: string, status: VocabularyItem["status"]) =>
  ({ term, translation, status }) as VocabularyItem;

const ITEMS = [item("look after", "chăm sóc", "NEW"), item("delay", "trì hoãn", "REVIEW")];

describe("filterItems", () => {
  it("matches term or translation, ignoring case and extra spaces", () => {
    expect(filterItems(ITEMS, "  Look   AFTER ", "ALL")).toEqual([ITEMS[0]]);
    expect(filterItems(ITEMS, "hoãn", "ALL")).toEqual([ITEMS[1]]);
    expect(filterItems(ITEMS, "zzz", "ALL")).toEqual([]);
  });

  it("combines the search with the status filter", () => {
    expect(filterItems(ITEMS, "", "REVIEW")).toEqual([ITEMS[1]]);
    expect(filterItems(ITEMS, "look", "REVIEW")).toEqual([]);
  });
});
