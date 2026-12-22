// Passage generation evals: every case in ./cases runs through the real
// generation code (real models, no database) once per variant in
// ./variants.ts, then deterministic checks and an LLM judge score the output.
//
//   pnpm eval                                  all suites, results in the terminal
//   pnpm eval:ui                               all suites, then browse them at localhost:3006
//   pnpm eval passage                          this suite only
//   EVAL_CASE=en-short-no-padding pnpm eval    one case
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
  name: "passage generation",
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
      // The label the app would store: the chosen level, or the model's label for AUTO.
      cefrLabel: options.targetLevel !== "AUTO" ? options.targetLevel : (generated.metadata?.cefrLevel ?? null),
      words: countWords(generated.content),
      setup: {
        model: overrides.model || PASSAGE_DEFAULTS.model,
        temperature: overrides.temperature ?? PASSAGE_DEFAULTS.temperature,
        metadataModel: overrides.metadataModel || PASSAGE_DEFAULTS.metadataModel,
        judgeModel: JUDGE_MODEL,
        instructions: overrides.instructions || buildPassageInstructions(options),
      },
    };
  },
  checkNames: ["length_in_range", "completeness", "forbidden_content", "plain_text_format", "cefr_label"],
  check: (testCase, output) => runChecks(output.content, output.cefrLabel, testCase),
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
    { label: "CEFR level", value: output.cefrLabel ?? "-" },
  ],
});
