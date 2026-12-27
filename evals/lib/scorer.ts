// One criterion of a suite, scored item by item: a question, a card, or the
// whole output as a single item. A scorer names who grades it, so changing the
// grader or running one scorer alone touches nothing else.
import type { z } from "zod";

export type ItemScore = {
  /** null when the scorer does not apply to the item, or only describes it. */
  pass: boolean | null;
  detail: string;
  /** A class the grader chose; the report counts them. */
  label?: string;
};

export const item = (pass: boolean | null, detail = "", label?: string): ItemScore => ({ pass, detail, label });

/** A single item that passes when a check found no problems. */
export const checked = (problems: string[], fine: string) => [item(problems.length === 0, problems.join("; ") || fine)];

export type Ask = <T extends z.ZodType>(schema: T, instructions: string, prompt: string) => Promise<z.infer<T>>;

/** `ask` reaches the scorer's own grader. `grader` numbers independent gradings. */
export type Grading = { ask: Ask; grader: number };

export type Scorer<C, R> = {
  name: string;
  /** harness: Claude Code, graded twice independently so the report can show agreement. */
  by: "code" | "haiku" | "harness";
  score: (testCase: C, output: R, grading: Grading) => ItemScore[] | Promise<ItemScore[]>;
};

/** Lets scorers that read their verdicts from the same answer share one call per output and grader. */
export function perOutput<C, R extends object, T>(fn: (testCase: C, output: R, grading: Grading) => Promise<T>) {
  const calls = new WeakMap<R, Map<number, Promise<T>>>();
  return (testCase: C, output: R, grading: Grading): Promise<T> => {
    let byGrader = calls.get(output);
    if (!byGrader) calls.set(output, (byGrader = new Map()));
    let call = byGrader.get(grading.grader);
    if (!call) byGrader.set(grading.grader, (call = fn(testCase, output, grading)));
    return call;
  };
}

/** The share of applicable items that pass, or null when there are none. */
export function passRate(items: ItemScore[]): number | null {
  const scored = items.filter((item) => item.pass !== null);
  return scored.length ? scored.filter((item) => item.pass).length / scored.length : null;
}
