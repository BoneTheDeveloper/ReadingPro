import { describe, expect, it } from "vitest";
import { shortcutFor } from "./review-shortcuts";

describe("shortcutFor", () => {
  it("flips with Space or Enter before the answer is shown", () => {
    expect(shortcutFor(" ", false, false)).toEqual({ type: "flip" });
    expect(shortcutFor("Enter", false, false)).toEqual({ type: "flip" });
    expect(shortcutFor("Enter", true, false)).toBeNull();
  });

  it("leaves Space and Enter to a focused button", () => {
    expect(shortcutFor(" ", false, true)).toBeNull();
  });

  it("rates with 1 to 4 only after the flip", () => {
    expect(["1", "2", "3", "4"].map((key) => shortcutFor(key, true, false))).toEqual(
      ["AGAIN", "HARD", "GOOD", "EASY"].map((rating) => ({ type: "rate", rating })),
    );
    expect(shortcutFor("3", false, false)).toBeNull();
    expect(shortcutFor("5", true, false)).toBeNull();
  });

  it("speaks with R", () => {
    expect(shortcutFor("R", false, false)).toEqual({ type: "speak" });
  });
});
