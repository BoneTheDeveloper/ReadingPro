// How scorers reach an AI judge, and the verdict it returns for a criterion.
import { generateText, Output, type LanguageModel } from "ai";
import { z } from "zod";
import { askHarness, HARNESS_MODEL } from "./harness";
import { item } from "./scorer";

/**
 * The judge makes up most of what an eval costs, so the default is a cheap one.
 * On 99 passages it cost about 14 times less than claude-sonnet-5.5 and agreed
 * with it on 78-99% of verdicts per criterion, but it is more lenient about
 * added claims. It is the only judge the gateway runs. Before adopting a prompt,
 * grade the cases that decide it with EVAL_JUDGE=harness, which uses Claude Code.
 */
export const JUDGE_MODEL = "anthropic/claude-haiku-5.5";
const useHarness = process.env.EVAL_JUDGE === "harness";
/** Names the judge that graded a run. */
export const JUDGE_LABEL = useHarness ? `claude-code/${HARNESS_MODEL}` : JUDGE_MODEL;

const verdict = z.object({
  verdict: z.enum(["PASS", "FAIL", "UNKNOWN"]).describe("UNKNOWN only when the material does not let you tell."),
  reason: z.string().describe("One or two sentences quoting the output where possible."),
});
export type Verdict = z.infer<typeof verdict>;

/** One criterion in a judge's answer, phrased as a question. */
export const criterion = (question: string) => verdict.describe(question);

/** One criterion answered for every numbered item. */
export const criterionPerItem = z.object({ items: z.array(verdict.extend({ number: z.number().int() })) });

/** A verdict the judge could not reach stays out of the pass rate. */
export const fromVerdict = (v: Verdict | undefined, label?: string) =>
  v ? item(v.verdict === "UNKNOWN" ? null : v.verdict === "PASS", v.reason, label) : item(null, "not graded");

export async function ask<T extends z.ZodType>(
  model: LanguageModel,
  schema: T,
  instructions: string,
  prompt: string,
): Promise<z.infer<T>> {
  if (useHarness) return askHarness(schema, instructions, prompt);
  const { output } = await generateText({
    model,
    output: Output.object({ schema }),
    abortSignal: AbortSignal.timeout(120_000),
    instructions,
    prompt,
    temperature: 0,
  });
  return output as z.infer<T>;
}
