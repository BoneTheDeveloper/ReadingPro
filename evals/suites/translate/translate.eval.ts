// Word lookup evals: the app's translate call on the words in ./cases, checked
// against accepted answers.
import { runAiTask } from "@/server/modules/ai-job";
import { translateWordTask } from "@/server/modules/translate/translate-tasks";
import { TranslateInputSchema } from "@/shared/reading/schema";
import { loadCases } from "../../lib/cases";
import { defineSuite } from "../../lib/suite";
import { caseSchema } from "./cases/schema";
import { scorers } from "./scorers";
import { variants } from "./variants";

defineSuite({
  name: "translate",
  cases: loadCases(new URL("./cases/", import.meta.url), caseSchema),
  variants,
  run: (testCase, overrides) =>
    runAiTask(
      translateWordTask,
      TranslateInputSchema.parse({ word: testCase.word, context: testCase.context }),
      { overrides },
    ),
  scorers,
  columns: (testCase, output) => [
    { label: "Headword", value: testCase.word },
    { label: "Translation", value: output.translation },
  ],
});
