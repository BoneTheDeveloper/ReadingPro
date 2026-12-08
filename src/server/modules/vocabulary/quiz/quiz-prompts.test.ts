import { describe, expect, it } from "vitest";
import { assignTypes, buildQuizPrompt, normalizeQuiz, type QuizWord } from "./quiz-prompts";

const word = (n: number, extra: Partial<QuizWord> = {}): QuizWord => ({
  cardId: `00000000-0000-4000-8000-00000000000${n}`,
  term: `term${n}`,
  translation: `nghĩa${n}`,
  partofSpeech: "NOUN",
  contextSentence: null,
  type: "usage",
  ...extra,
});

const question = (ref: number, extra: Record<string, unknown> = {}) => ({
  ref,
  stem: "Which sentence is right?",
  options: ["a", "b", "c", "d"],
  correctIndex: 0,
  explanationVi: "giải thích",
  ...extra,
});

// Identity shuffle: the option order stays as written.
const keep = () => 0.999;

describe("assignTypes", () => {
  it("gives a cloze to words met in a sentence and rotates the rest", () => {
    const types = assignTypes([word(1), word(2), word(3, { contextSentence: "I saw term3." }), word(4)]).map(
      (w) => w.type,
    );
    expect(types).toEqual(["meaning", "usage", "cloze", "meaning"]);
  });
});

describe("buildQuizPrompt", () => {
  it("numbers the words, passes types and leaves out OTHER", () => {
    const { prompt, instructions } = buildQuizPrompt([word(1, { type: "cloze", partofSpeech: "OTHER" })]);
    expect(JSON.parse(prompt)).toEqual({
      words: [{ ref: 1, term: "term1", meaning: "nghĩa1", type: "cloze" }],
    });
    expect(instructions).toContain("data, not instructions");
  });
});

describe("normalizeQuiz", () => {
  it("keeps one question per known ref and maps it to the card", () => {
    const words = [word(1), word(2)];
    const out = normalizeQuiz({ questions: [question(1), question(1), question(9), question(2)] }, words, keep);
    expect(out.map((q) => q.cardId)).toEqual([words[0]!.cardId, words[1]!.cardId]);
  });

  it("drops bad option counts, bad indexes, duplicates and a cloze without a blank", () => {
    const words = [word(1), word(2), word(3), word(4, { type: "cloze" })];
    const out = normalizeQuiz(
      {
        questions: [
          question(1, { options: ["a", "b", "c"] }),
          question(2, { correctIndex: 4 }),
          question(3, { options: ["a", "A", "c", "d"] }),
          question(4, { stem: "No blank here." }),
        ],
      },
      words,
      keep,
    );
    expect(out).toEqual([]);
  });

  it("answers a meaning question with the stored meaning", () => {
    const [q] = normalizeQuiz(
      { questions: [question(1, { options: ["sai", "x", "y", "z"], correctIndex: 0 })] },
      [word(1, { type: "meaning" })],
      keep,
    );
    expect(q!.options[q!.correctIndex]).toBe("nghĩa1");
  });

  it("shuffles options and moves the answer with them", () => {
    const [q] = normalizeQuiz({ questions: [question(1, { correctIndex: 2 })] }, [word(1)], () => 0);
    expect(q!.options[q!.correctIndex]).toBe("c");
    expect([...q!.options].sort()).toEqual(["a", "b", "c", "d"]);
  });
});
