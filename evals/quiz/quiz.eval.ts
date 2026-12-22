// Vocabulary quiz evals: the app's quiz prompt on the word lists in ./cases.
// A judge solves each question without seeing the key.
//
//   pnpm exec evalite run evals/quiz
import { z } from "zod";
import type { AiOverrides } from "@/server/lib/ai-overrides";
import { generateQuizQuestions, QUIZ_MODEL } from "@/server/modules/vocabulary/quiz/quiz-generator";
import { assignTypes } from "@/server/modules/vocabulary/quiz/quiz-prompts";
import { PartOfSpeech } from "@/shared/enums";
import { caseId, loadCases } from "../lib/cases";
import { compareWithKey, solveQuestions } from "../lib/judge";
import { check, containsForm } from "../lib/scorers";
import { defaultVariant, defineSuite, type Variant } from "../lib/suite";

const schema = z.object({
  id: caseId,
  note: z.string(),
  words: z.array(
    z.object({
      term: z.string().min(1),
      translation: z.string().min(1),
      partofSpeech: z.enum(PartOfSpeech),
      contextSentence: z.string().nullable(),
    }),
  ),
});

// Add variants here to compare models, prompts or temperatures.
const variants: Variant<AiOverrides>[] = [defaultVariant(QUIZ_MODEL)];

defineSuite({
  name: "vocabulary quiz",
  cases: loadCases(new URL("./cases/", import.meta.url), schema),
  variants,
  run: async (testCase, overrides) => {
    const words = assignTypes(testCase.words.map((word) => ({ ...word, cardId: word.term })));
    const questions = await generateQuizQuestions(words, undefined, overrides);
    return {
      // The app shuffles options at random; sorting them lets the judge's answer be cached.
      questions: questions.map((question) => {
        const options = [...question.options].sort();
        return { ...question, options, correctIndex: options.indexOf(question.options[question.correctIndex]!) };
      }),
    };
  },
  checkNames: ["question_per_word", "cloze_answer"],
  check: ({ words }, { questions }) => [
    check(
      "question_per_word",
      words.filter((w) => !questions.some((q) => q.term === w.term)).map((w) => `no question for "${w.term}"`),
      "every word asked",
    ),
    check(
      "cloze_answer",
      questions
        .filter((q) => q.type === "cloze" && !containsForm(q.options[q.correctIndex]!, q.term))
        .map((q) => `"${q.options[q.correctIndex]}" answers "${q.term}"`),
      "cloze answers are the term",
    ),
  ],
  judge: {
    criteria: ["answer_correctness", "single_correct_answer"],
    run: async (_testCase, { questions }, model) => {
      const keyed = questions.map((q) => ({ text: q.stem, options: q.options, correctIndex: q.correctIndex }));
      const solutions = await solveQuestions(
        "A vocabulary review quiz for a Vietnamese learner of English. When a question is only an English term, choose its Vietnamese meaning.",
        keyed.map(({ text, options }) => ({ text, options })),
        model,
      );
      return compareWithKey(keyed, solutions);
    },
  },
});
