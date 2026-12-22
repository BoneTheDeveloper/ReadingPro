// Studio artifact evals: the app's question and flashcard prompts on the cases
// in ./cases. A judge solves each question without seeing the key, and code
// compares the two.
//
//   pnpm exec evalite run evals/artifact
import { z } from "zod";
import { ARTIFACT_MODEL, generateFlashcards, generateQuestions } from "@/server/modules/artifact/artifact-generator";
import type { AiOverrides } from "@/server/lib/ai-overrides";
import { CEFRLevel } from "@/shared/enums";
import { flashcardGenerationOptionsSchema, questionGenerationOptionsSchema } from "@/shared/studio/generation-options";
import { caseId, loadCases } from "../lib/cases";
import { compareWithKey, judgeFlashcards, solveQuestions } from "../lib/judge";
import { check, containsForm, fold } from "../lib/scorers";
import { defaultVariant, defineSuite, type Variant } from "../lib/suite";

const base = { id: caseId, note: z.string(), passage: z.string().min(1), cefrLevel: z.enum(CEFRLevel) };
const squash = (text: string) => fold(text).replace(/[^a-z0-9]+/g, " ").trim();

// Add variants here to compare models, prompts or temperatures.
const variants: Variant<AiOverrides>[] = [defaultVariant(ARTIFACT_MODEL)];

defineSuite({
  name: "questions",
  cases: loadCases(
    new URL("./cases/questions/", import.meta.url),
    z.object({ ...base, options: questionGenerationOptionsSchema }),
  ),
  variants,
  run: (testCase, overrides) =>
    generateQuestions(testCase.passage, testCase.cefrLevel, testCase.options, undefined, overrides),
  // The app drops malformed questions silently, so the count matters.
  checkNames: ["question_count", "distinct_options", "source_faithfulness"],
  check: ({ passage, options }, { questions }) => [
    check(
      "question_count",
      questions.length === options.count ? [] : [`${questions.length} of ${options.count}`],
      "all written",
    ),
    check(
      "distinct_options",
      questions.filter((q) => new Set(q.options.map(squash)).size !== q.options.length).map((q) => q.text),
      "no repeated options",
    ),
    check(
      "source_faithfulness",
      questions
        .filter((q) => !q.sourceText || !squash(passage).includes(squash(q.sourceText)))
        .map((q) => `not in passage: "${q.sourceText}"`),
      "every source sentence found",
    ),
  ],
  judge: {
    criteria: ["answer_correctness", "single_correct_answer"],
    run: async ({ passage }, { questions }, model) =>
      compareWithKey(
        questions,
        await solveQuestions(
          `PASSAGE:\n${passage}`,
          questions.map(({ text, options }) => ({ text, options })),
          model,
        ),
      ),
  },
});

defineSuite({
  name: "flashcards",
  cases: loadCases(
    new URL("./cases/flashcards/", import.meta.url),
    z.object({ ...base, options: flashcardGenerationOptionsSchema }),
  ),
  variants,
  run: (testCase, overrides) =>
    generateFlashcards(testCase.passage, testCase.cefrLevel, testCase.options, undefined, overrides),
  checkNames: ["card_count", "front_faithfulness", "example_as_requested"],
  check: ({ passage, options }, { cards }) => [
    check("card_count", cards.length === options.count ? [] : [`${cards.length} of ${options.count}`], "all written"),
    check(
      "front_faithfulness",
      // A concept card's front is a question or a term of the writer's own.
      options.contentType === "CONCEPT"
        ? []
        : cards.filter((c) => !containsForm(passage, c.front)).map((c) => `not in passage: "${c.front}"`),
      "fronts come from the passage",
    ),
    check(
      "example_as_requested",
      cards.filter((c) => Boolean(c.example) !== options.withExample).map((c) => c.front),
      "as requested",
    ),
  ],
  judge: {
    criteria: ["meaning_correctness"],
    run: ({ passage }, { cards }, model) => judgeFlashcards(passage, cards, model),
  },
});
