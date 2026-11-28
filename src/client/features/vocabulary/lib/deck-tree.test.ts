import { describe, expect, it } from "vitest";
import { deckDepth, descendantsOf, visibleDecks } from "./deck-tree";

const SETS = [
  { id: "a", parentId: null, path: "A" },
  { id: "b", parentId: "a", path: "A::B" },
  { id: "c", parentId: "b", path: "A::B::C" },
  { id: "ab", parentId: null, path: "AB" },
];

describe("deck tree", () => {
  it("reads depth from the path", () => {
    expect(SETS.map(deckDepth)).toEqual([0, 1, 2, 0]);
  });

  it("finds descendants without matching a name that merely starts alike", () => {
    expect(descendantsOf(SETS, SETS[0]).map((s) => s.id)).toEqual(["b", "c"]);
  });

  it("hides the whole subtree of a collapsed set", () => {
    expect(visibleDecks(SETS, new Set(["a"])).map((s) => s.id)).toEqual(["a", "ab"]);
    expect(visibleDecks(SETS, new Set(["b"])).map((s) => s.id)).toEqual(["a", "b", "ab"]);
  });
});
