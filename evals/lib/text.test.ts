import { describe, expect, it } from "vitest";
import { containsForm } from "./text";

describe("containsForm", () => {
  it("accepts regular endings and rejects other words", () => {
    expect(containsForm("They reduced the costs.", "reduce")).toBe(true);
    expect(containsForm("She studies hard.", "study")).toBe(true);
    expect(containsForm("They looked after him.", "look after")).toBe(true);
    expect(containsForm("The library opens.", "harvest")).toBe(false);
  });

  it("accepts irregular forms", () => {
    expect(containsForm("Shops ran short of fresh food.", "run short of")).toBe(true);
    expect(containsForm("She went home.", "go")).toBe(true);
    expect(containsForm("She went home.", "give")).toBe(false);
  });
});
