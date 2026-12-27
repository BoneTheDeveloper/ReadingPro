// Passage generation evals: every case in ./cases runs through the real
// generation code (real models, no database), then the scorers grade it.
import { resolveAiTask } from "@/server/modules/ai-job/ai-task";
import { generatePassageContent } from "@/server/modules/passage/ingestion/generate";
import { passageContentTask } from "@/server/modules/passage/ingestion/passage-tasks";
import { normalizeSource } from "@/server/modules/passage/ingestion/preprocess";
import { passageGenerationOptionsSchema } from "@/shared/passage/schema";
import { loadCases } from "../../lib/cases";
import { JUDGE_LABEL } from "../../lib/judge";
import { defineSuite } from "../../lib/suite";
import { countWords } from "../../lib/text";
import { caseSchema } from "./cases/schema";
import { scorers } from "./scorers";
import { variants } from "./variants";

defineSuite({
  name: "passage",
  cases: loadCases(new URL("./cases/", import.meta.url), caseSchema),
  variants,
  run: async (testCase, overrides) => {
    const options = passageGenerationOptionsSchema.parse(testCase.options);
    const source = normalizeSource(testCase.sourceType, testCase.text);
    const { title, content } = await generatePassageContent(source, options, { overrides });
    return {
      content,
      title,
      words: countWords(content),
      setup: {
        ...resolveAiTask(passageContentTask, { source, options }, overrides),
        judgeModel: JUDGE_LABEL,
      },
    };
  },
  scorers,
  columns: (testCase, output) => [
    { label: "Source type", value: testCase.sourceType },
    {
      label: "Requested options",
      value: `${testCase.options.tone} · ${testCase.options.targetWords}w`,
    },
    { label: "Title", value: output.title ?? "-" },
    { label: "Word count", value: output.words },
  ],
});
