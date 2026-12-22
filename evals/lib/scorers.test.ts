import { describe, expect, it } from "vitest";
import { compareWithKey } from "./judge";
import { containsForm } from "./scorers";

const question = { text: "When does it open?", options: ["8", "9", "10", "11"], correctIndex: 1 };
const solve = (answerIndex: number, alsoCorrect: number[] = []) => [{ number: 1, answerIndex, alsoCorrect, reason: "r" }];

describe("compareWithKey", () => {
  it("passes a key the solver agrees with", () => {
    const result = compareWithKey([question], solve(1));
    expect(result.answer_correctness.pass).toBe(true);
    expect(result.single_correct_answer.pass).toBe(true);
  });

  it("fails a wrong key, an unanswered question and an ambiguous one", () => {
    expect(compareWithKey([question], solve(2)).answer_correctness.pass).toBe(false);
    expect(compareWithKey([question], []).answer_correctness.pass).toBe(false);
    expect(compareWithKey([question], solve(1, [2])).single_correct_answer.pass).toBe(false);
    expect(compareWithKey([question], solve(1, [1])).single_correct_answer.pass).toBe(true);
  });
});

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
