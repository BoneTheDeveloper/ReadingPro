// Passage generation evals: every case in ./cases runs through the real
// generation code (real models, no database) once per variant in
// ./variants.ts, then deterministic checks and an LLM judge score the output.
// Every model call is traced, so the UI shows each step's prompt, output,
// tokens and time.
//
//   pnpm eval                                  all cases, results in the terminal
//   pnpm eval:ui                               all cases, then browse them at localhost:3006
//   EVAL_CASE=en-short-no-padding pnpm eval    one case
import { gateway } from "ai";
import { evalite } from "evalite";
import { wrapAISDKModel } from "evalite/ai-sdk";
import { fileURLToPath } from "node:url";
import {
  PASSAGE_DEFAULTS,
  buildPassageInstructions,
  generatePassageContent,
} from "@/server/modules/passage/ingestion/generate";
import { normalizeSource } from "@/server/modules/passage/ingestion/preprocess";
import { passageGenerationOptionsSchema, type PassageMetadata } from "@/shared/passage/schema";
import { JUDGE_MODEL, judgePassage, type JudgeResult } from "../lib/judge";
import { loadPassageCases, type PassageCase } from "../lib/passage-case";
import { countWords, runChecks } from "../lib/scorers";
import { passageVariants } from "./variants";

const cases = loadPassageCases(fileURLToPath(new URL("./cases/", import.meta.url))).filter(
  (testCase) => !process.env.EVAL_CASE || testCase.id === process.env.EVAL_CASE,
);
if (cases.length === 0) throw new Error(`no case matched EVAL_CASE=${process.env.EVAL_CASE}`);

const traced = (modelId: string) => wrapAISDKModel(gateway(modelId));

type PassageOutput = {
  content: string;
  metadata: PassageMetadata | null;
  /** The label the app would store: the chosen level, or the model's label for AUTO. */
  cefrLabel: string | null;
  words: number;
  setup: { model: string; temperature: number; metadataModel: string; judgeModel: string; instructions: string };
};

// Every judge criterion is its own scorer; this runs the judge once per output.
const judgeRuns = new WeakMap<PassageOutput, Promise<JudgeResult>>();
const judgeOf = (testCase: PassageCase, output: PassageOutput) => {
  let run = judgeRuns.get(output);
  if (!run) {
    run = judgePassage(testCase, output.content, traced(JUDGE_MODEL));
    judgeRuns.set(output, run);
  }
  return run;
};

const checkScorer = (name: string) => ({
  name,
  scorer: ({ input, output }: { input: PassageCase; output: PassageOutput }) => {
    const check = runChecks(output.content, output.cefrLabel, input).find((c) => c.name === name);
    // A check that does not apply to this case (cefrLabel without allowedCefr) passes.
    return { score: check && !check.pass ? 0 : 1, metadata: { detail: check?.detail ?? "not checked" } };
  },
});

const judgeScorer = (name: "level" | "tone" | "faithful" | "caseExpectation") => ({
  name: `judge.${name}`,
  scorer: async ({ input, output }: { input: PassageCase; output: PassageOutput }) => {
    const judge = await judgeOf(input, output);
    return {
      score: judge[name].pass ? 1 : 0,
      metadata: { reason: judge[name].reason, estimatedCefr: judge.estimatedCefr },
    };
  },
});

evalite.each(passageVariants.map((variant) => ({ name: variant.name, input: variant.overrides, only: variant.only })))(
  "passage generation",
  {
    data: cases.map((testCase) => ({ input: testCase })),
    task: async (testCase, overrides): Promise<PassageOutput> => {
      const options = passageGenerationOptionsSchema.parse(testCase.options);
      const generated = await generatePassageContent({
        normalizedText: normalizeSource(testCase.sourceType, testCase.text),
        options,
        overrides: { ...overrides, wrapModel: traced },
      });
      return {
        content: generated.content,
        metadata: generated.metadata,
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
    scorers: [
      ...["length", "mustKeep", "mustNotContain", "plainPassage", "cefrLabel"].map(checkScorer),
      judgeScorer("level"),
      judgeScorer("tone"),
      judgeScorer("faithful"),
      judgeScorer("caseExpectation"),
    ],
    columns: ({ input, output }) => [
      { label: "Case", value: input.id },
      { label: "Source", value: input.sourceType },
      { label: "Options", value: `${input.options.targetLevel} · ${input.options.tone} · ${input.options.targetWords}w` },
      { label: "Model", value: output.setup.model },
      { label: "Words", value: output.words },
      { label: "CEFR", value: output.cefrLabel ?? "-" },
    ],
  },
);
