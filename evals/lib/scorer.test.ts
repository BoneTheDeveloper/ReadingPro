import { describe, expect, it } from "vitest";
import { fromVerdict } from "./judge";
import { passRate } from "./scorer";

describe("passRate", () => {
  it("leaves out items that do not apply or that the judge could not tell", () => {
    const items = [true, false, null].map((pass) => ({ pass, detail: "" }));
    expect(passRate(items)).toBe(0.5);
    expect(passRate([fromVerdict({ verdict: "UNKNOWN", reason: "" })])).toBeNull();
  });
});
