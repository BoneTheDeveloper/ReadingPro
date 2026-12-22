import { describe, expect, it } from "vitest";
import { splitTitle } from "./text";

describe("splitTitle", () => {
  it("separates the title line from the passage", () => {
    expect(splitTitle("TITLE: How Bees Make Honey\n\nBees make honey.\n\nThey work hard.\n")).toEqual({
      title: "How Bees Make Honey",
      content: "Bees make honey.\n\nThey work hard.",
    });
  });

  it("accepts a title the model wrapped in markdown", () => {
    expect(splitTitle("**Title: Bees**\nBees make honey.")).toEqual({ title: "Bees", content: "Bees make honey." });
  });

  it("keeps the whole text when there is no title line", () => {
    const text = "Bees make honey.\n\nThe title: Queen is given to one bee.";
    expect(splitTitle(text)).toEqual({ title: null, content: text });
  });

  it("leaves nothing as passage when only a title came back", () => {
    expect(splitTitle("TITLE: Bees")).toEqual({ title: "Bees", content: "" });
  });
});
