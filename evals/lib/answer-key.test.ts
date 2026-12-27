import { describe, expect, it } from "vitest";
import { compareWithKey } from "./answer-key";

const question = { text: "When does it open?", options: ["8", "9", "10", "11"], correctIndex: 1 };
const solution = (answerIndex: number, alsoCorrect: number[] = []) => ({ number: 1, answerIndex, alsoCorrect, reason: "r" });

describe("compareWithKey", () => {
  it("passes a key the solver agrees with", () => {
    expect(compareWithKey(question, solution(1)).pass).toBe(true);
    expect(compareWithKey(question, solution(1, [1])).pass).toBe(true);
  });

  it("fails a wrong key, an unanswered question and an ambiguous one", () => {
    expect(compareWithKey(question, solution(2)).pass).toBe(false);
    expect(compareWithKey(question, undefined).pass).toBe(false);
    expect(compareWithKey(question, solution(1, [2])).pass).toBe(false);
  });
});
