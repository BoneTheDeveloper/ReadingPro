// Shapes the eval page reads, and the helpers that turn them into what it shows.
// The page reads results generically: any check {name, pass, detail} and any
// judge field {pass, reason} is a criterion, scalar fields are facts, and case
// tables come from the case JSON's own keys. A new check, case field or suite
// therefore needs no UI change.

export type Criterion = { name: string; pass: boolean; detail: string };

export type EvalResult = {
  id: string;
  pass: boolean;
  error?: string | null;
  output?: string | null;
  latencyMs?: number;
  checks?: { name: string; pass: boolean; detail?: string }[];
  judge?: Record<string, unknown> | null;
  [key: string]: unknown;
};

export type EvalRun = {
  file: string;
  suite?: string;
  ranAt: string;
  models?: Record<string, string>;
  overrides?: { model?: string; instructions?: string };
  summary: { cases: number; passed: number };
  results: EvalResult[];
};

export type EvalCase = { id: string; [key: string]: unknown };

export type EvalData = {
  cases: EvalCase[];
  runs: EvalRun[];
  defaults: { passageModel: string; instructions: Record<string, string> };
  busy: boolean;
};

/** Groups cases by job kind (the run's suite), then by this case field per suite. */
const SUBGROUP_FIELD: Record<string, string> = { passage: "sourceType" };

const LONG_TEXT = 160;

export function criteriaOf(result: EvalResult | null | undefined): Criterion[] {
  if (!result || result.error) return [];
  const list: Criterion[] = (result.checks ?? []).map((c) => ({ name: c.name, pass: c.pass, detail: c.detail ?? "" }));
  for (const [key, value] of Object.entries(result.judge ?? {})) {
    if (value && typeof value === "object" && "pass" in value) {
      const verdict = value as { pass: boolean; reason?: string };
      list.push({ name: `judge.${key}`, pass: verdict.pass, detail: verdict.reason ?? "" });
    }
  }
  return list;
}

const RESERVED = new Set(["id", "pass", "checks", "judge", "error", "output"]);

const isLongText = (value: unknown): value is string => typeof value === "string" && value.length > LONG_TEXT;

/** Short scalar values a result carries besides its criteria; `*Ms` values shown in seconds. */
export function factsOf(result: EvalResult): [string, string][] {
  const facts: [string, unknown][] = Object.entries(result).filter(
    ([key, value]) => !RESERVED.has(key) && (value == null || typeof value !== "object") && !isLongText(value),
  );
  for (const [key, value] of Object.entries(result.judge ?? {})) {
    if (value == null || typeof value !== "object") facts.push([`judge.${key}`, value]);
  }
  return facts.map(([key, value]) => [
    key,
    /Ms$/.test(key) && typeof value === "number" ? formatSeconds(value) : value == null ? "–" : String(value),
  ]);
}

export const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });

export function runLabel(run: EvalRun): string {
  const parts = [`${formatTime(run.ranAt)} (${run.summary.passed}/${run.summary.cases})`];
  if (run.overrides?.model) parts.push(`model: ${run.overrides.model}`);
  if (run.overrides?.instructions) parts.push("edited prompt");
  return parts.join(" · ");
}

export const resultOf = (run: EvalRun | null | undefined, id: string) => run?.results.find((r) => r.id === id) ?? null;

export const percent = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);

function quantile(values: number[], q: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}

export type RunMetrics = { passRate: number | null; passCount: string; errors: number; p50: number | null; p95: number | null };

export function metricsOf(run: EvalRun): RunMetrics {
  const results = run.results;
  const passed = results.filter((r) => r.pass).length;
  const latencies = results.filter((r) => !r.error && r.latencyMs).map((r) => (r.latencyMs as number) / 1000);
  return {
    passRate: percent(passed, results.length),
    passCount: `${passed}/${results.length}`,
    errors: results.filter((r) => r.error).length,
    p50: quantile(latencies, 0.5),
    p95: quantile(latencies, 0.95),
  };
}

export type CriterionRate = { pass: number; total: number; failed: string[] };

export function criteriaRates(run: EvalRun | null): Map<string, CriterionRate> {
  const rates = new Map<string, CriterionRate>();
  for (const result of run?.results ?? []) {
    for (const c of criteriaOf(result)) {
      const entry = rates.get(c.name) ?? { pass: 0, total: 0, failed: [] };
      entry.total++;
      if (c.pass) entry.pass++;
      else entry.failed.push(result.id);
      rates.set(c.name, entry);
    }
  }
  return rates;
}

export function groupOf(run: EvalRun, testCase: EvalCase | undefined): string {
  const suite = run.suite ?? "other";
  const field = SUBGROUP_FIELD[suite];
  const sub = field ? testCase?.[field] : null;
  return [suite.toUpperCase(), typeof sub === "string" ? sub : null].filter(Boolean).join(" › ");
}

/** Long text a result carries besides its output, such as the instructions it ran with. */
export function resultTexts(result: EvalResult): [string, string][] {
  return Object.entries(result).filter((entry): entry is [string, string] => !RESERVED.has(entry[0]) && isLongText(entry[1]));
}

/**
 * What a run was set up with: its models, and whether the instructions were
 * the app's own. Older runs that did not record this show what they have.
 */
export function setupOf(run: EvalRun): [string, string][] {
  const rows: [string, string][] = Object.entries(run.models ?? {}).map(([key, value]) => [`${key} model`, value]);
  const used = [...new Set(run.results.map((r) => r.model).filter((m): m is string => typeof m === "string"))];
  if (used.length) {
    const index = rows.findIndex(([key]) => key === "passage model");
    const row: [string, string] = ["passage model", used.join(", ")];
    if (index >= 0) rows[index] = row;
    else rows.unshift(row);
  }
  rows.push(["instructions", run.overrides?.instructions ? "Edited for this run" : "App default"]);
  return rows;
}

/** Long top-level string fields of a case, such as the source text. */
export function longFields(testCase: EvalCase | undefined): [string, string][] {
  return Object.entries(testCase ?? {}).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length > LONG_TEXT,
  );
}

/** Every other non-empty case field, one table per nested object (options, expect, ...). */
export function caseTables(testCase: EvalCase | undefined): [string, [string, string][]][] {
  const groups = new Map<string, [string, string][]>();
  const add = (group: string, name: string, value: string) => {
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push([name, value]);
  };
  const walk = (obj: Record<string, unknown>, group: string | null, prefix: string) => {
    for (const [key, value] of Object.entries(obj)) {
      const name = prefix ? `${prefix}.${key}` : key;
      if (value && typeof value === "object" && !Array.isArray(value)) walk(value as Record<string, unknown>, group ?? key, group ? name : "");
      else if (!group && typeof value === "string" && value.length > LONG_TEXT) continue;
      else if (value === "" || value == null || (Array.isArray(value) && !value.length)) continue;
      else if (key !== "id") add(group ?? "case", name, Array.isArray(value) ? value.join(" · ") : String(value));
    }
  };
  walk(testCase ?? {}, null, "");
  return [...groups];
}
