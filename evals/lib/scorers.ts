// Deterministic checks for a generated passage. Each returns a named result so
// a report shows exactly which rule failed and why.
import type { PassageCase } from "./passage-case";

export type CheckResult = { name: string; pass: boolean; detail: string };

/** Lower case without accents, so "Hòa Lâm" matches "Hoa Lam". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * The accepted word range: the case's own, or targetWords +/-15% as the prompt
 * asks. The prompt also forbids padding a source that has less content than
 * the target, so a shorter source lowers the floor to 70% of its own length.
 */
export function lengthWindow(testCase: PassageCase): { min: number; max: number } {
  if (testCase.expect.length) return testCase.expect.length;
  const target = testCase.options.targetWords;
  const floor = Math.min(target * 0.85, countWords(testCase.text) * 0.7);
  return { min: Math.round(floor), max: Math.round(target * 1.15) };
}

export function checkLength(output: string, testCase: PassageCase): CheckResult {
  const words = countWords(output);
  const { min, max } = lengthWindow(testCase);
  return { name: "length_in_range", pass: words >= min && words <= max, detail: `${words} words, expected ${min}-${max}` };
}

/** An item may list accepted spellings separated by "|", such as "27%|27 percent". */
export function checkMustKeep(output: string, testCase: PassageCase): CheckResult {
  const text = fold(output);
  const missing = testCase.expect.mustKeep.filter(
    (item) => !item.split("|").some((spelling) => text.includes(fold(spelling.trim()))),
  );
  return {
    name: "completeness",
    pass: missing.length === 0,
    detail: missing.length === 0 ? "all kept" : `missing: ${missing.join(", ")}`,
  };
}

export function checkMustNotContain(output: string, testCase: PassageCase): CheckResult {
  // Padded with spaces so a pattern like " um " also matches at either end.
  const text = ` ${fold(output).replace(/\s+/g, " ")} `;
  const found = testCase.expect.mustNotContain.filter((item) => text.includes(fold(item)));
  return {
    name: "forbidden_content",
    pass: found.length === 0,
    detail: found.length === 0 ? "none found" : `found: ${found.join(", ")}`,
  };
}

/** The prompt asks for the passage only: no markdown, title, preamble or commentary. */
export function checkPlainPassage(output: string): CheckResult {
  const problems: string[] = [];
  if (/^\s*#/m.test(output)) problems.push("markdown heading");
  if (/\*\*|__|^\s*[-*] /m.test(output)) problems.push("markdown emphasis or list");
  if (/^\s*(title|here is|here's|sure)\b/i.test(output)) problems.push("title or preamble");
  return { name: "plain_text_format", pass: problems.length === 0, detail: problems.join(", ") || "plain prose" };
}

/** Only for cases that pin the CEFR label the app stores (AUTO level). */
export function checkCefrLabel(label: string | null | undefined, testCase: PassageCase): CheckResult | null {
  const allowed = testCase.expect.allowedCefr;
  if (!allowed) return null;
  return {
    name: "cefr_label",
    pass: label != null && allowed.includes(label as (typeof allowed)[number]),
    detail: `label ${label ?? "none"}, allowed ${allowed.join("/")}`,
  };
}

export function runChecks(output: string, cefrLabel: string | null | undefined, testCase: PassageCase): CheckResult[] {
  return [
    checkLength(output, testCase),
    checkMustKeep(output, testCase),
    checkMustNotContain(output, testCase),
    checkPlainPassage(output),
    checkCefrLabel(cefrLabel, testCase),
  ].filter((check): check is CheckResult => check !== null);
}

/**
 * True when the text uses the term, allowing regular endings: every word of the
 * term must start some word of the text, give or take its last two letters.
 * Irregular forms (go, went) do not match.
 */
export function containsForm(text: string, term: string): boolean {
  const split = (value: string) => fold(value).split(/[^a-z0-9]+/).filter(Boolean);
  const words = split(text);
  const wanted = split(term);
  return (
    wanted.length > 0 &&
    wanted.every((part) => {
      const stem = part.slice(0, Math.max(3, part.length - 2));
      return words.some((word) => word.startsWith(stem));
    })
  );
}

export const check = (name: string, problems: string[], fine: string): CheckResult => ({
  name,
  pass: problems.length === 0,
  detail: problems.join("; ") || fine,
});
