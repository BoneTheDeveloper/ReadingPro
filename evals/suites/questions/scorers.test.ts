import { describe, expect, it } from "vitest";
import { fitsDifficulty, scorers } from "./scorers";

const scorer = (name: string) => scorers.find((s) => s.name === name)!;

describe("question scorers", () => {
  it("matches what a question demands with its difficulty", () => {
    const stated = { evidence: "ONE_SENTENCE", wording: "PARAPHRASE" } as const;
    const inferred = { evidence: "SEVERAL_SENTENCES", wording: "INFERENCE" } as const;
    expect([fitsDifficulty("EASY", stated), fitsDifficulty("MEDIUM", stated), fitsDifficulty("HARD", stated)]).toEqual([true, true, false]);
    expect([fitsDifficulty("EASY", inferred), fitsDifficulty("HARD", inferred)]).toEqual([false, true]);
    expect(fitsDifficulty("HARD", { evidence: "NOT_IN_PASSAGE", wording: "INFERENCE" })).toBeNull();
  });

  it("asks for no source sentence on a Not Given statement", async () => {
    const question = { format: "TRUE_FALSE_NOT_GIVEN" as const, text: "s", options: ["True", "False", "Not Given"], correctIndex: 2, sourceText: "", explanation: "" };
    const score = scorer("source_faithfulness").score as unknown as (c: unknown, o: unknown) => { pass: boolean | null }[];
    expect(score({ passage: "p" }, { questions: [question] })[0]!.pass).toBeNull();
  });
});
