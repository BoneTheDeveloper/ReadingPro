import { describe, expect, it } from "vitest";
import { splitByTerm } from "./cloze";

const blanked = (sentence: string, term: string) =>
  splitByTerm(sentence, term)
    ?.map((part) => (part.isTerm ? "____" : part.text))
    .join("") ?? null;

describe("splitByTerm", () => {
  it("blanks the exact word, ignoring case", () => {
    expect(blanked("Delay costs money.", "delay")).toBe("____ costs money.");
  });

  it("blanks a word with a regular ending", () => {
    expect(blanked("The flight was delayed.", "delay")).toBe("The flight was ____.");
  });

  it("blanks every occurrence, so none gives the answer away", () => {
    expect(blanked("Run, then keep running", "run")).toBe("____, then keep ____");
  });

  it("blanks a phrase", () => {
    expect(blanked("She looks after him.", "look after")).toBe("She ____ him.");
  });

  it("is null when the term is absent", () => {
    expect(splitByTerm("Nothing to see.", "delay")).toBeNull();
  });

  it("keeps the original spelling of the matched word", () => {
    expect(splitByTerm("It was Delayed.", "delay")).toContainEqual({ text: "Delayed", isTerm: true });
  });
});
