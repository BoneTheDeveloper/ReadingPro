// Passage generation evals: every case in ./cases runs through the real
// generation code (real models, no database), then code checks and a judge.
import { resolveAiTask } from "@/server/modules/ai-job/ai-task";
import { generatePassageContent } from "@/server/modules/passage/ingestion/generate";
import { passageContentTask, passageTitleTask } from "@/server/modules/passage/ingestion/passage-tasks";
import { normalizeSource } from "@/server/modules/passage/ingestion/preprocess";
import { passageGenerationOptionsSchema } from "@/shared/passage/schema";
import { loadCases } from "../lib/cases";
import { JUDGE_MODEL, judgePassage } from "../lib/judge";
import { passageCaseSchema } from "../lib/passage-case";
import { countWords, runChecks } from "../lib/scorers";
import { defineSuite } from "../lib/suite";
import { passageVariants } from "./variants";

defineSuite({
  name: "passage",
  cases: loadCases(new URL("./cases/", import.meta.url), passageCaseSchema),
  variants: passageVariants,
  run: async (testCase, overrides) => {
    const options = passageGenerationOptionsSchema.parse(testCase.options);
    const source = normalizeSource(testCase.sourceType, testCase.text);
    const generated = await generatePassageContent({ normalizedText: source, options, overrides });
    return {
      content: generated.content,
      metadata: generated.metadata,
      words: countWords(generated.content),
      setup: {
        ...resolveAiTask(passageContentTask, { source, options }, overrides),
        titleModel: overrides.title?.model || passageTitleTask.model,
        judgeModel: JUDGE_MODEL,
      },
    };
  },
  checkNames: ["length_in_range", "completeness", "forbidden_content", "plain_text_format"],
  check: (testCase, output) => runChecks(output.content, testCase),
  judge: {
    criteria: ["cefr_simplicity", "fluency", "faithfulness", "tone_match", "task_requirements"],
    run: (testCase, output, model) => judgePassage(testCase, output.content, model),
  },
  columns: (testCase, output) => [
    { label: "Source type", value: testCase.sourceType },
    {
      label: "Requested options",
      value: `${testCase.options.targetLevel} · ${testCase.options.tone} · ${testCase.options.targetWords}w`,
    },
    { label: "Word count", value: output.words },
  ],
});
