// The only place that registers evals with Evalite. A suite gives its cases,
// how to run one, its code checks and its judge; this adds variants, metering,
// the time and cost columns and a summary line per variant. Cases, checks and
// judges do not import Evalite, so they can move to another runner.
import type { LanguageModel } from "ai";
import { evalite } from "evalite";
import { afterAll } from "vitest";
import { JUDGE_MODEL, type Verdict } from "./judge";
import type { CheckResult } from "./scorers";
import { formatCost, formatUsd, meteredModel, sumUsage, withUsage, type StepUsage } from "./usage";

export type Variant<O> = {
  name: string;
  overrides: O;
  /** Run only this variant while iterating on it. */
  only?: boolean;
};

/** The app's own setup, named after its model so history shows what ran. */
export const defaultVariant = (model: string) => ({ name: `default - ${model}`, overrides: {} });

type Measured = { latencyMs: number; usage: StepUsage[] };
type JudgeRun = { verdicts: Record<string, Verdict>; usage: StepUsage[]; ms: number };

export function defineSuite<C extends { id: string }, O extends object, R extends object, J extends string>(suite: {
  name: string;
  cases: C[];
  variants: Variant<O>[];
  run: (testCase: C, overrides: O & { wrapModel: typeof meteredModel }) => Promise<R>;
  checkNames: string[];
  check: (testCase: C, output: R) => CheckResult[];
  judge?: {
    criteria: J[];
    run: (testCase: C, output: R, model: LanguageModel) => Promise<Record<J, Verdict>>;
  };
  columns?: (testCase: C, output: R) => { label: string; value: string | number }[];
}) {
  const cases = suite.cases.filter((c) => !process.env.EVAL_CASE || c.id === process.env.EVAL_CASE);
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
      const { value, usage } = await withUsage(() =>
        suite.run(testCase, { ...variant.overrides, wrapModel: meteredModel }),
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
          return { score: check && !check.pass ? 0 : 1, metadata: { detail: check?.detail ?? "not checked" } };
        },
      })),
      ...(suite.judge?.criteria ?? []).map((criterion) => ({
        name: `judge.${criterion}`,
        scorer: async ({ input, output }: { input: C; output: Output }) => {
          const { verdicts, usage, ms } = await judgeOf(input, output);
          const { pass, reason } = verdicts[criterion];
          return { score: pass ? 1 : 0, metadata: { reason, judgeMs: ms, judgeUsage: usage } };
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
  });
}
