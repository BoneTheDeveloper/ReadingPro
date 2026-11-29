import { describe, expect, it } from "vitest";
import { flattenDeckPath } from "./deck-name";
import { SetNameSchema } from "./set-schema";

describe("flattenDeckPath", () => {
  it("joins the names of a path with a dash", () => {
    expect(flattenDeckPath("IELTS :: Unit 1::Part A")).toBe("IELTS - Unit 1 - Part A");
    expect(flattenDeckPath("Plain")).toBe("Plain");
  });

  it("always gives a name a deck may have", () => {
    for (const path of ["A:::B", "::A::", `${"x".repeat(58)}::y`, `${"x".repeat(59)}:z`]) {
      expect(SetNameSchema.safeParse(flattenDeckPath(path)).success).toBe(true);
    }
  });
});
