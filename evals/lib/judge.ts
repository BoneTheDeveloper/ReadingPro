// LLM-as-judge for the qualities code cannot check: CEFR level, tone, fidelity
// to the source and the case's own criteria. It grades against the case's
// written `judge` expectation and must quote the reason for every verdict.
import { generateObject, type LanguageModel } from "ai";
import { z } from "zod";
import type { PassageCase } from "./passage-case";

/**
 * A stronger model than the ones under test: gpt-4o-mini misread Vietnamese
 * sources and reported numbers that were there as invented. Override with
 * EVAL_JUDGE_MODEL.
 */
export const JUDGE_MODEL = process.env.EVAL_JUDGE_MODEL || "anthropic/claude-sonnet-5.5";

const verdict = z.object({
  pass: z.boolean(),
  reason: z.string().describe("One or two sentences quoting the passage where possible."),
});

export const judgeResultSchema = z.object({
  estimatedCefr: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  level: verdict.describe("Is the passage written at the requested CEFR level?"),
  tone: verdict.describe("Does the passage use the requested tone?"),
  faithful: verdict.describe("Does it avoid facts, names or numbers that the source does not state?"),
  caseExpectation: verdict.describe("Does it meet the case-specific expectation?"),
});

export type JudgeResult = z.infer<typeof judgeResultSchema>;

const INSTRUCTIONS = `You grade English reading passages that an app wrote for language learners.
You receive the source text, the options the learner chose, a case-specific expectation, and the generated passage.
Be strict and literal. Fail a criterion when in doubt. When the requested level is AUTO, judge the level against CEFR B1-B2.
A passage translated from another language is faithful when it keeps the meaning; translation itself is not a change of facts.`;

export async function judgePassage(
  testCase: PassageCase,
  passage: string,
  model: LanguageModel = JUDGE_MODEL,
): Promise<JudgeResult> {
  const { object } = await generateObject({
    model,
    schema: judgeResultSchema,
    abortSignal: AbortSignal.timeout(120_000),
    instructions: INSTRUCTIONS,
    prompt: [
      `REQUESTED OPTIONS: level ${testCase.options.targetLevel}, tone ${testCase.options.tone}, fidelity ${testCase.options.fidelity}, about ${testCase.options.targetWords} words.`,
      `CASE EXPECTATION: ${testCase.expect.judge}`,
      `SOURCE (${testCase.sourceType}):\n${testCase.text}`,
      `GENERATED PASSAGE:\n${passage}`,
    ].join("\n\n"),
    temperature: 0,
  });
  return object;
}

export function judgePassed(result: JudgeResult): boolean {
  return result.level.pass && result.tone.pass && result.faithful.pass && result.caseExpectation.pass;
}
