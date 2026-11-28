import { describe, expect, it } from "vitest";
import { findTerm } from "./term-match";

const found = (sentence: string, term: string) => {
  const match = findTerm(sentence, term);
  return match && sentence.slice(match.start, match.end);
};

describe("findTerm", () => {
  it("finds the exact word, ignoring case", () => {
    expect(found("Delay is costly.", "delay")).toBe("Delay");
  });

  it("allows the regular endings", () => {
    expect(found("It delays us.", "delay")).toBe("delays");
    expect(found("The flight was delayed.", "delay")).toBe("delayed");
    expect(found("We are making progress.", "make")).toBe("making");
    expect(found("She studies hard.", "study")).toBe("studies");
    expect(found("The bus stopped.", "stop")).toBe("stopped");
    expect(found("He was running.", "run")).toBe("running");
  });

  it("matches whole words only", () => {
    expect(found("The category is empty.", "cat")).toBeNull();
    expect(found("Một bobcat.", "cat")).toBeNull();
    expect(found("Nothing here.", "delay")).toBeNull();
  });

  it("does not take another word that merely starts like the term", () => {
    const lookalikes = [
      ["and", "an"], ["card", "car"], ["wind", "win"], ["planes", "plan"], ["notes", "not"], ["used", "us"], ["cared", "car"],
    ];
    for (const [word, term] of lookalikes) expect(found(`A ${word} here.`, term)).toBeNull();
  });

  it("keeps the endings those shapes do take", () => {
    expect(found("She goes home.", "go")).toBe("goes");
    expect(found("It was planned.", "plan")).toBe("planned");
    expect(found("They visited us.", "visit")).toBe("visited");
    expect(found("Two boxes.", "box")).toBe("boxes");
    expect(found("We liked it.", "like")).toBe("liked");
  });

  it("finds a phrase with an inflected word", () => {
    expect(found("She looks  after him.", "look after")).toBe("looks  after");
    expect(found("Look at it after lunch.", "look after")).toBeNull();
  });

  it("treats the term as text, not as a pattern", () => {
    expect(found("Use C++ daily.", "c++")).toBe("C++");
    expect(findTerm("anything", "  ")).toBeNull();
  });
});
