// Runs one passage case (generation, code checks, LLM judge) and saves runs.
// Shared by the vitest eval (`pnpm eval`) and the local eval UI (`pnpm eval:ui`)
// so both score cases the same way.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  PASSAGE_METADATA_MODEL,
  PASSAGE_MODEL,
  buildPassageInstructions,
  generatePassageContent,
  type PassageGenerationOverrides,
} from "@/server/modules/passage/ingestion/generate";
import { passageGenerationOptionsSchema } from "@/shared/passage/schema";
import { normalizeSource } from "@/server/modules/passage/ingestion/preprocess";
import { JUDGE_MODEL, judgePassage, judgePassed, type JudgeResult } from "./judge";
import type { PassageCase } from "./passage-case";
import { countWords, runChecks, type CheckResult } from "./scorers";

export const RESULTS_DIR = fileURLToPath(new URL("../results/", import.meta.url));
export const PASSAGE_CASES_DIR = fileURLToPath(new URL("../passage/cases/", import.meta.url));

export type CaseResult = {
  id: string;
  pass: boolean;
  /** The passage model and the full instructions this case was generated with. */
  model: string;
  instructions: string;
  latencyMs: number;
  words: number;
  cefrLabel: string | null;
  checks: CheckResult[];
  judge: JudgeResult | null;
  error: string | null;
  output: string | null;
};

export type PassageRun = {
  suite: "passage";
  ranAt: string;
  models: { passage: string; metadata: string; judge: string };
  /** Present only when the run used a model or instructions other than the app's. */
  overrides?: { model?: string; instructions?: string };
  summary: { cases: number; passed: number };
  results: CaseResult[];
};

/** Never throws: a failed generation or judge call is recorded in `error`. */
export async function runPassageCase(
  testCase: PassageCase,
  overrides: PassageGenerationOverrides = {},
): Promise<CaseResult> {
  const startedAt = performance.now();
  const result: CaseResult = {
    id: testCase.id,
    pass: false,
    model: overrides.model || PASSAGE_MODEL,
    instructions: overrides.instructions || buildPassageInstructions(passageGenerationOptionsSchema.parse(testCase.options)),
    latencyMs: 0,
    words: 0,
    cefrLabel: null,
    checks: [],
    judge: null,
    error: null,
    output: null,
  };
  try {
    const generated = await generatePassageContent({
      normalizedText: normalizeSource(testCase.sourceType, testCase.text),
      options: testCase.options,
      overrides,
    });
    result.latencyMs = Math.round(performance.now() - startedAt);
    result.output = generated.content;
    result.words = countWords(generated.content);
    // The label the app would store: the chosen level, or the model's label for AUTO.
    result.cefrLabel =
      testCase.options.targetLevel !== "AUTO" ? testCase.options.targetLevel : (generated.metadata?.cefrLevel ?? null);
    result.checks = runChecks(generated.content, result.cefrLabel, testCase);
    result.judge = await judgePassage(testCase, generated.content);
    result.pass = result.checks.every((check) => check.pass) && judgePassed(result.judge);
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
  }
  return result;
}

/** Writes evals/results/passage-<timestamp>.json and returns the run and its file name. */
export function saveRun(
  results: CaseResult[],
  overrides: PassageGenerationOverrides = {},
): { run: PassageRun; file: string } {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const ranAt = new Date().toISOString();
  const used = Object.fromEntries(Object.entries(overrides).filter(([, value]) => value));
  const run: PassageRun = {
    suite: "passage",
    ranAt,
    models: { passage: overrides.model || PASSAGE_MODEL, metadata: PASSAGE_METADATA_MODEL, judge: JUDGE_MODEL },
    ...(Object.keys(used).length ? { overrides: used } : {}),
    summary: { cases: results.length, passed: results.filter((r) => r.pass).length },
    results: [...results].sort((a, b) => a.id.localeCompare(b.id)),
  };
  const file = `passage-${ranAt.replace(/[:.]/g, "-")}.json`;
  writeFileSync(`${RESULTS_DIR}${file}`, `${JSON.stringify(run, null, 2)}\n`);
  return { run, file };
}
