// Passage generation evals: every case in ./cases runs through the real
// generation code (real models, no database), then deterministic checks and an
// LLM judge score the output. Results are written to evals/results/.
//
//   pnpm eval                                  all cases
//   EVAL_CASE=en-short-no-padding pnpm eval    one case
//   pnpm eval:ui                               browse runs and run cases from a local page
import { afterAll, describe, it } from "vitest";
import { judgePassed } from "../lib/judge";
import { loadPassageCases } from "../lib/passage-case";
import { PASSAGE_CASES_DIR, runPassageCase, saveRun, type CaseResult } from "../lib/passage-runner";

const cases = loadPassageCases(PASSAGE_CASES_DIR).filter(
  (testCase) => !process.env.EVAL_CASE || testCase.id === process.env.EVAL_CASE,
);

const results: CaseResult[] = [];

describe.concurrent("passage generation", () => {
  // Concurrent tests must use their own `expect`.
  it("has cases to run", ({ expect }) => {
    expect(cases.length, "no case matched EVAL_CASE").toBeGreaterThan(0);
  });

  for (const testCase of cases) {
    it(testCase.id, async ({ expect }) => {
      const result = await runPassageCase(testCase);
      results.push(result);
      if (result.error) throw new Error(result.error);

      for (const check of result.checks) expect.soft(check.pass, `${check.name}: ${check.detail}`).toBe(true);
      expect.soft(result.judge && judgePassed(result.judge), `judge: ${JSON.stringify(result.judge)}`).toBe(true);
    });
  }
});

afterAll(() => {
  const { run, file } = saveRun(results);
  console.log(`\n${run.summary.passed}/${run.summary.cases} passage cases passed. Report: evals/results/${file}`);
});
