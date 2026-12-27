import { describe, expect, it } from "vitest";
import type { QuizQuestion } from "@/shared/vocabulary/quiz-schema";
import type { ItemScore } from "../../lib/scorer";
import { scorers } from "./scorers";

const word = (term: string, translation: string) => ({ term, translation, partofSpeech: "VERB", contextSentence: null });
const words = [word("reduce", "giảm bớt"), word("postpone", "hoãn lại")];
const cloze = (stem: string, options: string[]) => ({ term: "reduce", type: "cloze", stem, options, correctIndex: 0 }) as QuizQuestion;
const passes = (name: string, question: QuizQuestion) => {
  const score = scorers.find((s) => s.name === name)!.score as unknown as (c: unknown, o: unknown) => ItemScore[];
  return score({ words }, { questions: [question] }).map((i) => i.pass);
};

describe("quiz scorers", () => {
  it("notices a word without a question", () => {
    expect(passes("question_per_word", cloze("We ____ costs.", ["reduce"]))).toEqual([true, false]);
  });

  it("limits a cloze to its term and 20 words", () => {
    expect(passes("cloze_format", cloze("They ____ the costs.", ["reduced", "a", "b", "c"]))).toEqual([true]);
    expect(passes("cloze_format", cloze("They ____ the costs.", ["raised", "a", "b", "c"]))).toEqual([false]);
    expect(passes("cloze_format", cloze("word ".repeat(21), ["reduce", "a", "b", "c"]))).toEqual([false]);
  });
});
