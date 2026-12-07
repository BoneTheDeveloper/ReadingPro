import { describe, expect, it } from "vitest";
import type { VocabularyCard, VocabularyItem } from "@/shared/vocabulary/schema";
import { browseRows, matchesFilter, toRows } from "./browse-filters";

const now = new Date(2026, 10, 29, 12);
const day = (offset: number, hour = 12) => new Date(2026, 10, 29 + offset, hour);

const card = (fields: Partial<VocabularyCard> = {}) =>
  ({ id: crypto.randomUUID(), ordinal: 0, status: "REVIEW", dueAt: day(0), lastReviewAt: null, ...fields }) as VocabularyCard;

const item = (term: string, cards: VocabularyCard[], fields: Partial<VocabularyItem> = {}) =>
  ({
    id: crypto.randomUUID(),
    term,
    translation: `${term} nghĩa`,
    vocabularySetId: "d1",
    createdAt: day(-3),
    cards,
    ...fields,
  }) as VocabularyItem;

const items = [
  item("b", [card({ dueAt: day(-1) })]),
  item("a", [card({ dueAt: day(0, 23) })]),
  item("c", [card({ status: "NEW" })], { createdAt: day(0, 0), vocabularySetId: "d2" }),
  item("d", [card({ dueAt: day(1, 0), lastReviewAt: day(0, 1) })]),
];

const terms = (filter: Parameters<typeof matchesFilter>[1]) =>
  toRows(items)
    .filter((row) => matchesFilter(row, filter, now))
    .map((row) => row.item.term);

describe("browse filters", () => {
  it("filters by today, status and deck", () => {
    expect(terms({ key: "today", id: "due" })).toEqual(["b", "a"]);
    expect(terms({ key: "today", id: "overdue" })).toEqual(["b"]);
    expect(terms({ key: "today", id: "added" })).toEqual(["c"]);
    expect(terms({ key: "today", id: "studied" })).toEqual(["d"]);
    expect(terms({ key: "status", id: "NEW" })).toEqual(["c"]);
    expect(terms({ key: "deck", id: "d2" })).toEqual(["c"]);
  });

  it("searches term and translation and sorts new cards last by due date", () => {
    const sort = { key: "due" as const, dir: 1 as const };
    const rows = toRows(items);

    expect(browseRows(rows, { filter: null, search: "", sort }, now).map((r) => r.item.term)).toEqual([
      "b",
      "a",
      "d",
      "c",
    ]);
    expect(browseRows(rows, { filter: null, search: " A  NGH", sort }, now).map((r) => r.item.term)).toEqual(["a"]);
  });
});
