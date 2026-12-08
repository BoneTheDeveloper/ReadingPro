// Passage generation evals: every case in ./cases runs through the real
// generation code (real models, no database), then deterministic checks and an
// LLM judge score the output. Results are written to evals/results/.
//
//   pnpm eval                          all cases
//   EVAL_CASE=en-short-no-padding pnpm eval   one case
//   pnpm eval:report                   rebuild evals/results/index.html
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, describe, it } from "vitest";
import {
  PASSAGE_METADATA_MODEL,
  PASSAGE_MODEL,
  generatePassageContent,
} from "@/server/modules/passage/ingestion/generate";
import { normalizeSource } from "@/server/modules/passage/ingestion/preprocess";
import { JUDGE_MODEL, judgePassage, judgePassed, type JudgeResult } from "../lib/judge";
import { loadPassageCases } from "../lib/passage-case";
import { writeEvalReport } from "../lib/report-html";
import { countWords, runChecks, type CheckResult } from "../lib/scorers";

const cases = loadPassageCases(fileURLToPath(new URL("./cases/", import.meta.url))).filter(
  (testCase) => !process.env.EVAL_CASE || testCase.id === process.env.EVAL_CASE,
);

type CaseResult = {
  id: string;
  pass: boolean;
  latencyMs: number;
  words: number;
  cefrLabel: string | null;
  checks: CheckResult[];
  judge: JudgeResult | null;
  error: string | null;
  output: string | null;
};

const results: CaseResult[] = [];

describe.concurrent("passage generation", () => {
  // Concurrent tests must use their own `expect`.
  it("has cases to run", ({ expect }) => {
    expect(cases.length, "no case matched EVAL_CASE").toBeGreaterThan(0);
  });

  for (const testCase of cases) {
    it(testCase.id, async ({ expect }) => {
      const startedAt = performance.now();
      const result: CaseResult = {
        id: testCase.id,
        pass: false,
        latencyMs: 0,
        words: 0,
        cefrLabel: null,
        checks: [],
        judge: null,
        error: null,
        output: null,
      };
      results.push(result);

      try {
        const generated = await generatePassageContent({
          normalizedText: normalizeSource(testCase.sourceType, testCase.text),
          options: testCase.options,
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
        throw error;
      }

      for (const check of result.checks) expect.soft(check.pass, `${check.name}: ${check.detail}`).toBe(true);
      expect.soft(judgePassed(result.judge), `judge: ${JSON.stringify(result.judge)}`).toBe(true);
    });
  }
});

afterAll(() => {
  const dir = fileURLToPath(new URL("../results/", import.meta.url));
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const report = {
    suite: "passage",
    ranAt: new Date().toISOString(),
    models: { passage: PASSAGE_MODEL, metadata: PASSAGE_METADATA_MODEL, judge: JUDGE_MODEL },
    summary: { cases: results.length, passed: results.filter((r) => r.pass).length },
    results: results.sort((a, b) => a.id.localeCompare(b.id)),
  };
  const file = `${dir}passage-${stamp}.json`;
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\n${report.summary.passed}/${report.summary.cases} passage cases passed. Report: ${file}`);
  console.log(`Browse and compare runs: ${writeEvalReport()}`);
});
