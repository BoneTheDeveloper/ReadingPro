// Vocabulary quiz evals: the app's quiz prompt on the word lists in ./cases.
import { generateQuizQuestions } from "@/server/modules/vocabulary/quiz/quiz-generator";
import { assignTypes } from "@/server/modules/vocabulary/quiz/quiz-tasks";
import { sortOptions } from "../../lib/answer-key";
import { loadCases } from "../../lib/cases";
import { defineSuite } from "../../lib/suite";
import { caseSchema } from "./cases/schema";
import { scorers } from "./scorers";
import { variants } from "./variants";

defineSuite({
  name: "quiz",
  cases: loadCases(new URL("./cases/", import.meta.url), caseSchema),
  variants,
  run: async (testCase, overrides) => {
    const words = assignTypes(testCase.words.map((word) => ({ ...word, cardId: word.term })));
    const questions = await generateQuizQuestions(words, { overrides });
    return { questions: questions.map(sortOptions) };
  },
  scorers,
});
