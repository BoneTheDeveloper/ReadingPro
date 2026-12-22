// The only place that registers evals with Evalite. A suite gives its cases,
// how to run one, its code checks and its judge; this adds variants, metering,
// the time and cost columns and a summary line per variant. Cases, checks and
// judges do not import Evalite, so they can move to another runner.
import type { LanguageModel } from "ai";
import { evalite } from "evalite";
import { afterAll } from "vitest";
import { createComparison } from "./comparison";
import { JUDGE_MODEL, type Verdict } from "./judge";
import type { CheckResult } from "./scorers";
import { asRepeat, formatCost, formatUsd, meteredModel, sumUsage, withUsage, type StepUsage } from "./usage";

export type Variant<O> = {
  name: string;
  overrides: O;
  /** Run only this variant while iterating on it. */
  only?: boolean;
};

/**
 * What users get today. The name leaves the model out, so its history goes on
 * when the app changes model; each case's output names the model.
 * Name any other variant after the one thing it changes.
 */
export const appVariant = { name: "app", overrides: {} };

type Suite<C extends { id: string }, O extends object, R extends object, J extends string> = {
  name: string;
  cases: C[];
  /** The first one is the baseline the others are compared with. */
  variants: Variant<O>[];
  run: (testCase: C, overrides: O & { wrapModel: typeof meteredModel }) => Promise<R>;
  checkNames: string[];
  check: (testCase: C, output: R) => CheckResult[];
  judge?: {
    criteria: J[];
    run: (testCase: C, output: R, model: LanguageModel) => Promise<Record<J, Verdict>>;
  };
  columns?: (testCase: C, output: R) => { label: string; value: string | number }[];
};

/** Replaces text in the app's prompt. Fails when it is gone, so a variant never tests nothing. */
export const swap = (from: string, to: string) => (current: string) => {
  if (!current.includes(from)) throw new Error(`The prompt has no "${from}"`);
  return current.replace(from, () => to);
};

type Measured = { latencyMs: number; usage: StepUsage[] };
type JudgeRun = { verdicts: Record<string, Verdict>; usage: StepUsage[]; ms: number };

export function defineSuite<C extends { id: string }, O extends object, R extends object, J extends string>(
  suite: Suite<C, O, R, J>,
) {
  const only = process.env.EVAL_CASE ? process.env.EVAL_CASE.split(",") : null;
  const cases = suite.cases.filter((c) => !only || only.includes(c.id));
  // EVAL_CASE names a case of another suite: this one has nothing to run.
  if (cases.length === 0) {
    evalite.skip(suite.name, { data: [], task: (input: string) => input });
    return;
  }

  type Output = R & Measured;
  const totals = new Map<string, { task: Measured[]; judge: StepUsage[] }>();
  const variantOf = new WeakMap<Output, string>();
  const totalOf = (variant: string) => {
    let total = totals.get(variant);
    if (!total) totals.set(variant, (total = { task: [], judge: [] }));
    return total;
  };

  const comparison = createComparison(suite.name, suite.variants.map((v) => v.name));
  const record = (testCase: C, output: Output, criterion: string, pass: boolean) => {
    comparison.add(testCase.id, criterion, variantOf.get(output)!, pass);
    return pass ? 1 : 0;
  };
  // Runs begun per variant and case, to number the repeats.
  const started = new Map<string, number>();

  // Every judge criterion is its own scorer; this runs the judge once per output.
  const judgeRuns = new WeakMap<Output, Promise<JudgeRun>>();
  const judgeOf = (testCase: C, output: Output) => {
    let run = judgeRuns.get(output);
    if (!run) {
      const startedAt = performance.now();
      run = withUsage(() => suite.judge!.run(testCase, output, meteredModel(JUDGE_MODEL, "judge"))).then(
        ({ value, usage }) => {
          totalOf(variantOf.get(output)!).judge.push(...usage);
          return { verdicts: value, usage, ms: Math.round(performance.now() - startedAt) };
        },
      );
      judgeRuns.set(output, run);
    }
    return run;
  };

  evalite.each(suite.variants.map((v) => ({ name: v.name, input: v, only: v.only })))(suite.name, {
    data: cases.map((input) => ({ input })),
    task: async (testCase: C, variant: Variant<O>): Promise<Output> => {
      const startedAt = performance.now();
      const runKey = `${variant.name}/${testCase.id}`;
      const repeat = started.get(runKey) ?? 0;
      started.set(runKey, repeat + 1);
      const { value, usage } = await withUsage(() =>
        asRepeat(repeat, () => suite.run(testCase, { ...variant.overrides, wrapModel: meteredModel })),
      );
      const output: Output = { ...value, latencyMs: Math.round(performance.now() - startedAt), usage };
      variantOf.set(output, variant.name);
      totalOf(variant.name).task.push(output);
      return output;
    },
    scorers: [
      ...suite.checkNames.map((name) => ({
        name,
        scorer: ({ input, output }: { input: C; output: Output }) => {
          const check = suite.check(input, output).find((c) => c.name === name);
          // A check that does not apply to this case passes.
          return {
            score: record(input, output, name, check?.pass ?? true),
            metadata: { detail: check?.detail ?? "not checked" },
          };
        },
      })),
      ...(suite.judge?.criteria ?? []).map((criterion) => ({
        name: `judge.${criterion}`,
        scorer: async ({ input, output }: { input: C; output: Output }) => {
          const { verdicts, usage, ms } = await judgeOf(input, output);
          const { pass, reason } = verdicts[criterion];
          return {
            score: record(input, output, `judge.${criterion}`, pass),
            metadata: { reason, judgeMs: ms, judgeUsage: usage },
          };
        },
      })),
    ],
    columns: ({ input, output, scores }) => {
      const judge = scores.find((score) => score.name.startsWith("judge."))?.metadata as
        | { judgeMs: number; judgeUsage: StepUsage[] }
        | undefined;
      const cached = sumUsage(output.usage).cachedCalls > 0;
      return [
        { label: "Case", value: input.id },
        ...(suite.columns?.(input, output) ?? []),
        { label: "Input tokens", value: sumUsage(output.usage).inputTokens },
        { label: "Output tokens", value: sumUsage(output.usage).outputTokens },
        { label: "Duration", value: cached ? "cached" : `${(output.latencyMs / 1000).toFixed(1)} s` },
        { label: "Cost", value: formatCost(output.usage) },
        ...(suite.judge
          ? [
              {
                label: "Judge duration",
                value: !judge
                  ? "-"
                  : sumUsage(judge.judgeUsage).cachedCalls
                    ? "cached"
                    : `${(judge.judgeMs / 1000).toFixed(1)} s`,
              },
              { label: "Judge cost", value: formatCost(judge?.judgeUsage ?? []) },
            ]
          : []),
      ];
    },
  });

  afterAll(() => {
    for (const [variant, { task, judge }] of totals) {
      const taskSum = sumUsage(task.flatMap((t) => t.usage));
      const judgeSum = sumUsage(judge);
      // Cached answers return at once, so they would make a setup look fast.
      const fresh = task.filter((t) => sumUsage(t.usage).cachedCalls === 0);
      const time = fresh.length
        ? `${(fresh.reduce((sum, t) => sum + t.latencyMs, 0) / fresh.length / 1000).toFixed(1)} s`
        : "cached";
      const perCase = taskSum.costUsd === null ? null : taskSum.costUsd / task.length;
      process.stdout.write(
        `\n[${suite.name} / ${variant}] ${task.length} runs, task ${formatUsd(perCase)} and ${time} per run, ` +
          `judge ${suite.judge ? formatUsd(judgeSum.costUsd) : "none"} in total, ` +
          `${taskSum.cachedCalls + judgeSum.cachedCalls} of ${taskSum.calls + judgeSum.calls} calls cached\n`,
      );
    }
    if (suite.variants.length > 1) process.stdout.write(comparison.table());
  });
}
