// Comprehension question evals: the app's question prompt on the cases in ./cases.
import { generateQuestions } from "@/server/modules/artifact/artifact-generator";
import { questionGenerationOptionsSchema } from "@/shared/studio/generation-options";
import { sortOptions } from "../../lib/answer-key";
import { loadCases, sharedPassage } from "../../lib/cases";
import { defineSuite } from "../../lib/suite";
import { caseSchema } from "./cases/schema";
import { scorers } from "./scorers";
import { variants } from "./variants";

/** The same passage at every difficulty, to see whether the option changes the questions. */
const difficultyCases = ["ferry", "sleep"].flatMap((passage) =>
  ["EASY", "MEDIUM", "HARD"].map((difficulty) => ({
    id: `level-${passage}-${difficulty.toLowerCase()}`,
    note: "One passage at each difficulty.",
    passage: sharedPassage.parse(passage),
    options: questionGenerationOptionsSchema.parse({ count: 5, difficulty }),
  })),
);

defineSuite({
  name: "questions",
  cases: [...loadCases(new URL("./cases/", import.meta.url), caseSchema), ...difficultyCases],
  variants,
  run: async ({ passage, options }, overrides) => {
    const { questions } = await generateQuestions(passage, options, { overrides });
    return { questions: questions.map((q) => (q.format === "TRUE_FALSE_NOT_GIVEN" ? q : sortOptions(q))) };
  },
  scorers,
});
