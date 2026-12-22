// Passage generation evals: every case in ./cases runs through the real
// generation code (real models, no database), then code checks and a judge.
import { resolveInstructions } from "@/server/lib/ai-overrides";
import {
  PASSAGE_DEFAULTS,
  buildPassageInstructions,
  generatePassageContent,
} from "@/server/modules/passage/ingestion/generate";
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
    const generated = await generatePassageContent({
      normalizedText: normalizeSource(testCase.sourceType, testCase.text),
      options,
      overrides,
    });
    return {
      content: generated.content,
      metadata: generated.metadata,
      words: countWords(generated.content),
      setup: {
        model: overrides.model || PASSAGE_DEFAULTS.model,
        temperature: overrides.temperature ?? PASSAGE_DEFAULTS.temperature,
        metadataModel: overrides.metadataModel || PASSAGE_DEFAULTS.metadataModel,
        judgeModel: JUDGE_MODEL,
        instructions: resolveInstructions(buildPassageInstructions(options), overrides),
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
