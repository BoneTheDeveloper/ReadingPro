// Builds evals/results/index.html: one self-contained page that shows every
// passage eval run, each case's output next to its source, the judge's
// verdicts, and the difference between two runs (for example before and after
// a prompt change). Plain Node only, so `node evals/lib/report-html.ts` runs it.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RESULTS_DIR = fileURLToPath(new URL("../results/", import.meta.url));
const CASES_DIR = fileURLToPath(new URL("../passage/cases/", import.meta.url));
const TEMPLATE = fileURLToPath(new URL("./report-template.html", import.meta.url));

function readJsonFiles(dir: string, keep: (file: string) => boolean): { file: string; data: unknown }[] {
  let files: string[];
  try {
    files = readdirSync(dir).filter(keep).sort();
  } catch {
    return [];
  }
  return files.flatMap((file) => {
    try {
      return [{ file, data: JSON.parse(readFileSync(join(dir, file), "utf8")) as unknown }];
    } catch {
      console.warn(`skipped unreadable ${file}`);
      return [];
    }
  });
}

/** Writes the page and returns its path. Runs newest first; cases as they are now. */
export function writeEvalReport(): string {
  const runs = readJsonFiles(RESULTS_DIR, (file) => /^passage-.*\.json$/.test(file))
    .map(({ file, data }) => ({ file, ...(data as object) }))
    .reverse();
  const cases = readJsonFiles(CASES_DIR, (file) => file.endsWith(".json")).map(({ data }) => data);
  // "<" escaped so no string in the data can close the script tag.
  const payload = JSON.stringify({ runs, cases, builtAt: new Date().toISOString() }).replace(/</g, "\\u003c");
  const html = readFileSync(TEMPLATE, "utf8").replace("/*__EVAL_DATA__*/null", payload);
  const out = join(RESULTS_DIR, "index.html");
  writeFileSync(out, html);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(`Eval report: ${writeEvalReport()}`);
}
