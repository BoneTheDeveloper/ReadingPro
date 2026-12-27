// The only place that registers evals with Evalite. A suite gives its cases,
// variants, scorers and how to run a case; this adds metering, the time and
// cost columns and a summary line per variant. Cases and scorers do not import
// Evalite, so they can move to another runner.
import { evalite } from "evalite";
import { afterAll } from "vitest";
import type { AiOverrides } from "@/server/modules/ai-job";
import { createComparison } from "./comparison";
import { askHarness } from "./harness";
import { ask, JUDGE_MODEL } from "./judge";
import { passRate, type ItemScore, type Scorer } from "./scorer";
import { asRepeat, formatCost, formatUsd, meteredModel, sumUsage, withUsage, type StepUsage } from "./usage";

/**
 * One setup to compare. `input` holds the values it changes, written out in
 * full; anything left out keeps the app's value.
 */
export type Variant<I = unknown> = {
  name: string;
  input: Pick<AiOverrides<I>, "model" | "temperature" | "instructions">;
  /** Run only this variant while iterating on it. */
  only?: boolean;
};

/**
 * What users get today. The name leaves the model out, so its history goes on
 * when the app changes model; each case's output names the model.
 * Name any other variant after the one thing it changes.
 */
export const appVariant = { name: "app", input: {} };

type Suite<C extends { id: string }, I, R extends object> = {
  name: string;
  cases: C[];
  /** The first one is the baseline the others are compared with. */
  variants: Variant<I>[];
  /** `overrides` is the variant's input plus metering; pass it on to the app's code. */
  run: (testCase: C, overrides: AiOverrides<I>) => Promise<R>;
  scorers: Scorer<C, R>[];
  columns?: (testCase: C, output: R) => { label: string; value: string | number }[];
};

const list = (name: string) => process.env[name]?.split(",") ?? null;

/** Independent gradings by a harness scorer. */
const HARNESS_GRADERS = 2;

async function runScorer<C, R>(scorer: Scorer<C, R>, testCase: C, output: R) {
  const grade = (grader: number): Promise<ItemScore[]> =>
    Promise.resolve(
      scorer.score(testCase, output, {
        grader,
        ask: (schema, instructions, prompt) =>
          scorer.by === "harness"
            ? askHarness(schema, instructions, prompt, grader)
            : ask(meteredModel(JUDGE_MODEL, "judge"), schema, instructions, prompt),
      }),
    );
  const { value, usage } = await withUsage(() =>
    Promise.all(Array.from({ length: scorer.by === "harness" ? HARNESS_GRADERS : 1 }, (_, i) => grade(i))),
  );
  return { items: value[0]!, others: value.slice(1), usage };
}

type Measured = { latencyMs: number; usage: StepUsage[] };

export function defineSuite<C extends { id: string }, I, R extends object>(suite: Suite<C, I, R>) {
  const [caseIds, scorerNames, variantNames] = [list("EVAL_CASE"), list("EVAL_SCORER"), list("EVAL_VARIANT")];
  const cases = suite.cases.filter((c) => !caseIds || caseIds.includes(c.id));
  const variants = suite.variants.filter((v) => !variantNames || variantNames.includes(v.name));
  const scorers = suite.scorers.filter((s) => !scorerNames || scorerNames.includes(s.name));
  // The filters name something in another suite: this one has nothing to run.
  if (cases.length === 0 || variants.length === 0 || scorers.length === 0) {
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

  const comparison = createComparison(suite.name, variants.map((v) => v.name));
  // Runs begun per variant and case, to number the repeats.
  const started = new Map<string, number>();

  evalite.each(variants.map((v) => ({ name: v.name, input: v, only: v.only })))(suite.name, {
    data: cases.map((input) => ({ input })),
    task: async (testCase: C, variant: Variant<I>): Promise<Output> => {
      const startedAt = performance.now();
      const runKey = `${variant.name}/${testCase.id}`;
      const repeat = started.get(runKey) ?? 0;
      started.set(runKey, repeat + 1);
      const { value, usage } = await withUsage(() =>
        asRepeat(repeat, () => suite.run(testCase, { ...variant.input, wrapModel: meteredModel })),
      );
      const output: Output = { ...value, latencyMs: Math.round(performance.now() - startedAt), usage };
      variantOf.set(output, variant.name);
      totalOf(variant.name).task.push(output);
      return output;
    },
    scorers: scorers.map((scorer) => ({
      name: scorer.name,
      scorer: async ({ input, output }: { input: C; output: Output }) => {
        const variant = variantOf.get(output)!;
        const { items, others, usage } = await runScorer(scorer, input, output);
        totalOf(variant).judge.push(...usage);
        for (const { pass } of items) if (pass !== null) comparison.add(input.id, scorer.name, variant, pass);
        const rate = passRate(items);
        // Evalite needs a number; the report leaves these out.
        return { score: rate ?? 1, metadata: { applicable: rate !== null, by: scorer.by, items, others, usage } };
      },
    })),
    columns: ({ input, output, scores }) => {
      const judgeUsage = scores.flatMap((score) => (score.metadata as { usage?: StepUsage[] } | undefined)?.usage ?? []);
      const cached = sumUsage(output.usage).cachedCalls > 0;
      return [
        { label: "Case", value: input.id },
        ...(suite.columns?.(input, output) ?? []),
        { label: "Input tokens", value: sumUsage(output.usage).inputTokens },
        { label: "Output tokens", value: sumUsage(output.usage).outputTokens },
        { label: "Duration", value: cached ? "cached" : `${(output.latencyMs / 1000).toFixed(1)} s` },
        { label: "Cost", value: formatCost(output.usage) },
        ...(judgeUsage.length ? [{ label: "Judge cost", value: formatCost(judgeUsage) }] : []),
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
          `judge ${judge.length ? formatUsd(judgeSum.costUsd) : "none"} in total, ` +
          `${taskSum.cachedCalls + judgeSum.cachedCalls} of ${taskSum.calls + judgeSum.calls} calls cached\n`,
      );
    }
    if (variants.length > 1) process.stdout.write(comparison.table());
  });
}
