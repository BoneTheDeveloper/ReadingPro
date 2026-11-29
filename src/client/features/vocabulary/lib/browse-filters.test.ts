import { describe, expect, it } from "vitest";
import type { VocabularyItem } from "@/shared/vocabulary/schema";
import { browseItems, matchesFilter } from "./browse-filters";

const now = new Date(2026, 10, 29, 12);
const day = (offset: number, hour = 12) => new Date(2026, 10, 29 + offset, hour);

const item = (term: string, fields: Partial<VocabularyItem> = {}) =>
  ({
    term,
    translation: `${term} nghĩa`,
    status: "REVIEW",
    vocabularySetId: "d1",
    dueAt: day(0),
    createdAt: day(-3),
    lastReviewAt: null,
    ...fields,
  }) as VocabularyItem;

const items = [
  item("b", { dueAt: day(-1) }),
  item("a", { dueAt: day(0, 23) }),
  item("c", { status: "NEW", createdAt: day(0, 0), vocabularySetId: "d2" }),
  item("d", { dueAt: day(1, 0), lastReviewAt: day(0, 1) }),
];

const terms = (filter: Parameters<typeof matchesFilter>[1]) =>
  items.filter((i) => matchesFilter(i, filter, now)).map((i) => i.term);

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

    expect(browseItems(items, { filter: null, search: "", sort }, now).map((i) => i.term)).toEqual([
      "b",
      "a",
      "d",
      "c",
    ]);
    expect(browseItems(items, { filter: null, search: " A  NGH", sort }, now).map((i) => i.term)).toEqual(["a"]);
  });
});
