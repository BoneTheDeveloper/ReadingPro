import { describe, expect, it } from "vitest";
import { compareTyped } from "./type-answer-diff";

describe("compareTyped", () => {
  it("accepts the answer whatever the case and outer spaces", () => {
    expect(compareTyped("  Schedule ", "schedule")).toEqual({
      exact: true,
      typed: [{ text: "Schedule", ok: true }],
      expected: [{ text: "schedule", ok: true }],
    });
  });

  it("marks wrong typed characters and missed answer characters", () => {
    const result = compareTyped("schedual", "schedule");
    expect(result.exact).toBe(false);
    expect(result.typed).toEqual([
      { text: "schedu", ok: true },
      { text: "a", ok: false },
      { text: "l", ok: true },
    ]);
    expect(result.expected).toEqual([
      { text: "schedul", ok: true },
      { text: "e", ok: false },
    ]);
  });

  it("shows the whole answer as missed when nothing was typed", () => {
    expect(compareTyped("", "go")).toEqual({ exact: false, typed: [], expected: [{ text: "go", ok: false }] });
  });
});
