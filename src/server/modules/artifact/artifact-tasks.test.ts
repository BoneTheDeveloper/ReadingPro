import { describe, expect, it } from "vitest";
import { flashcardContentSchema, questionContentSchema } from "@/shared/studio/artifact";
import {
  flashcardGenerationOptionsSchema,
  questionGenerationOptionsSchema,
} from "@/shared/studio/generation-options";
import { flashcardsTask, normalizeFlashcards, normalizeQuestions, questionOutputSchemaFor, questionsTask } from "./artifact-tasks";

const q = (over: Partial<Parameters<typeof normalizeQuestions>[0]["questions"][number]> = {}) => ({
  format: "MULTIPLE_CHOICE" as const,
  text: "Q?",
  options: ["a", "b", "c", "d"],
  correctIndex: 0,
  sourceText: "s",
  explanation: "e",
  ...over,
});

describe("question generation", () => {
  it("defaults to 5 multiple-choice questions explained in Vietnamese", () => {
    const options = questionGenerationOptionsSchema.parse({});
    expect(options).toMatchObject({ count: 5, formats: ["MULTIPLE_CHOICE"], difficulty: "MEDIUM", explanationLanguage: "VI" });
    expect(questionsTask.prompt({ passage: "text", options })).toContain("exactly 5 questions");
  });

  it("turns each option into an instruction", () => {
    const options = questionGenerationOptionsSchema.parse({
      count: 10,
      difficulty: "HARD",
      formats: ["FILL_BLANK", "TRUE_FALSE_NOT_GIVEN"],
      explanationLanguage: "EN",
    });
    const input = { passage: "text", options };
    const instructions = questionsTask.instructions(input);
    expect(questionsTask.prompt(input)).toContain("exactly 10 questions");
    expect(instructions).toContain("FILL_BLANK:");
    expect(instructions).toContain("TRUE_FALSE_NOT_GIVEN:");
    expect(instructions).not.toContain("MULTIPLE_CHOICE:");
    expect(instructions).toContain("HARD:");
    expect(instructions).not.toContain("MEDIUM:");
    expect(instructions).toContain("Write in English");
  });

  it("fixes True/False/Not Given options, drops broken and unrequested items, trims to count", () => {
    const options = questionGenerationOptionsSchema.parse({ count: 2, formats: ["MULTIPLE_CHOICE", "TRUE_FALSE_NOT_GIVEN"] });
    const out = normalizeQuestions(
      {
        questions: [
          q({ format: "TRUE_FALSE_NOT_GIVEN", options: ["yes", "no"], correctIndex: 2 }),
          q({ correctIndex: 7 }),
          q({ format: "FILL_BLANK" }),
          q(),
          q(),
        ],
      },
      options,
    );
    expect(out).toHaveLength(2);
    expect(out[0].options).toEqual(["True", "False", "Not Given"]);
    expect(out[0].correctIndex).toBe(2);
    expect(questionContentSchema.parse({ questions: out }).questions).toHaveLength(2);
  });

  it("shuffles the options and moves the answer with them", () => {
    const options = questionGenerationOptionsSchema.parse({});
    const [out] = normalizeQuestions({ questions: [q({ correctIndex: 2 })] }, options, () => 0);
    expect(out!.options).not.toEqual(["a", "b", "c", "d"]);
    expect(out!.options[out!.correctIndex]).toBe("c");
  });

  it("still reads questions saved before formats existed", () => {
    const old = { questions: [{ text: "Q", options: ["a", "b", "c", "d"], correctIndex: 1, sourceText: "s", explanation: "e" }] };
    expect(questionContentSchema.parse(old).questions[0].format).toBe("MULTIPLE_CHOICE");
  });
});

describe("flashcard generation", () => {
  it("defaults to 5 word cards", () => {
    const options = flashcardGenerationOptionsSchema.parse({});
    expect(options.count).toBe(5);
    expect(flashcardsTask.prompt({ passage: "text", options })).toContain("exactly 5 flashcards");
  });

  it("dedupes fronts, keeps examples on word cards only, and trims to count", () => {
    const cards = [
      { front: "Run", back: "chạy", example: "I run." },
      { front: "run ", back: "chạy", example: "" },
      { front: "walk", back: "đi bộ", example: "We walk." },
      { front: "swim", back: "bơi", example: "" },
    ];
    const ideas = normalizeFlashcards({ cards }, flashcardGenerationOptionsSchema.parse({ count: 2, contentType: "CONCEPT" }));
    expect(ideas.map((c) => c.front)).toEqual(["Run", "walk"]);
    expect(ideas.every((c) => c.example === null)).toBe(true);

    const words = normalizeFlashcards({ cards }, flashcardGenerationOptionsSchema.parse({ count: 3 }));
    expect(words.map((c) => c.example)).toEqual(["I run.", "We walk.", null]);
    expect(flashcardContentSchema.parse({ cards: words }).cards).toHaveLength(3);
  });

  it("still reads 5-card decks saved without examples", () => {
    const old = { cards: Array.from({ length: 5 }, (_, i) => ({ front: `f${i}`, back: `b${i}` })) };
    expect(flashcardContentSchema.parse(old).cards).toHaveLength(5);
  });

  it("still reads a deck made with a content type that no longer exists", () => {
    const old = { cards: [{ front: "f", back: "b" }], settings: { count: 5, contentType: "PHRASE", withExample: true } };
    expect(flashcardContentSchema.parse(old)).toMatchObject({ cards: [{ front: "f" }], settings: null });
  });
});

describe("questionOutputSchemaFor", () => {
  const options = questionGenerationOptionsSchema.parse({ count: 1, formats: ["TRUE_FALSE_NOT_GIVEN"] });
  const item = { text: "t", options: ["True"], correctIndex: 0, sourceText: "s", explanation: "e" };
  const parses = (...formats: string[]) =>
    questionOutputSchemaFor(options).safeParse({ questions: formats.map((format) => ({ ...item, format })) }).success;

  it("accepts only the chosen formats and the exact count", () => {
    expect(parses("TRUE_FALSE_NOT_GIVEN")).toBe(true);
    expect(parses("MULTIPLE_CHOICE")).toBe(false);
    expect(parses()).toBe(false);
    expect(parses("TRUE_FALSE_NOT_GIVEN", "TRUE_FALSE_NOT_GIVEN")).toBe(false);
  });
});
