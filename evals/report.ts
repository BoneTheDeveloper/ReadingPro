// Reads finished eval runs back from Evalite's database.
//   pnpm eval:report                     rates per scorer and variant, latest run of each suite
//   pnpm eval:report --group difficulty  the same, split by one of the case's options
//   pnpm eval:report --sheet             writes a blind sheet of 30 questions to grade by hand
//   pnpm eval:report --human             compares the filled sheet with the grader
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { ItemScore } from "./lib/scorer";

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const SHEET = path("./human/questions.tsv");
const SHEET_SIZE = 30;

const { values: args } = parseArgs({
  options: {
    run: { type: "string" },
    group: { type: "string" },
    sheet: { type: "boolean" },
    human: { type: "boolean" },
  },
});

type Question = { text: string; options: string[]; correctIndex: number };
type Case = { id: string; passage?: string; options?: Record<string, unknown> };
type Row = {
  evalId: number;
  suite: string;
  variant: string;
  input: Case;
  output: { questions?: Question[] };
  scorer: string;
  by: string;
  items: ItemScore[];
  others: ItemScore[][];
};

const db = new DatabaseSync(path("./.evalite.db"), { readOnly: true });
const rows: Row[] = db
  .prepare(
    `select e.id evalId, s.name suite, s.variant_name variant, s.variant_group variantGroup, s.run_id run,
            e.input, e.output, x.name scorer, x.metadata
     from scores x join evals e on e.id = x.eval_id join suites s on s.id = e.suite_id
     where e.status = 'success' order by e.id, x.id`,
  )
  .all()
  .flatMap((raw) => {
    const metadata = JSON.parse((raw.metadata as string | null) ?? "{}");
    // Only runs with item scores can be counted; older ones have none.
    if (!Array.isArray(metadata.items)) return [];
    return [{ ...raw, ...metadata, suite: raw.variantGroup ?? raw.suite, input: JSON.parse(raw.input as string), output: JSON.parse(raw.output as string) }];
  })
  .filter((row, _i, all) => {
    const latest = Math.max(...all.filter((r) => r.suite === row.suite).map((r) => r.run));
    return row.run === (args.run ? Number(args.run) : latest);
  });
if (rows.length === 0) throw new Error("No item-level results. Run pnpm eval first.");

const share = (part: number, whole: number) => (whole ? `${part}/${whole} (${Math.round((100 * part) / whole)}%)` : "-");
const unique = <T>(values: T[]) => [...new Set(values)];

function report() {
  for (const suite of unique(rows.map((r) => r.suite))) {
    const own = rows.filter((r) => r.suite === suite);
    const variants = unique(own.map((r) => r.variant));
    const groupOf = (r: Row) => (args.group ? String(r.input.options?.[args.group] ?? "-") : "");
    console.log(`\n## ${suite}\n\n| Scorer | Graded by | ${variants.join(" | ")} | Graders agree |\n|---|---|${variants.map(() => "---|").join("")}---|`);
    for (const scorer of unique(own.map((r) => r.scorer))) {
      for (const group of unique(own.map(groupOf)).sort()) {
        const mine = own.filter((r) => r.scorer === scorer && groupOf(r) === group);
        const itemsOf = (variant: string) => mine.filter((r) => r.variant === variant).flatMap((r) => r.items);
        const cells = variants.map((variant) => {
          const items = itemsOf(variant);
          const scored = items.filter((i) => i.pass !== null);
          if (scored.length) return share(scored.filter((i) => i.pass).length, scored.length);
          const labels = items.flatMap((i) => i.label ?? []);
          return unique(labels).sort().map((l) => `${l} ${labels.filter((x) => x === l).length}`).join(", ") || "-";
        });
        const pairs = mine.flatMap((r) => r.others.flatMap((other) => r.items.map((i, n) => [i, other[n]] as const)));
        const judged = pairs.filter(([a, b]) => a.label !== undefined || b?.label !== undefined);
        const agree = judged.filter(([a, b]) => a.label === b?.label).length;
        console.log(`| ${scorer}${group && ` ${group}`} | ${mine[0]?.by ?? "-"} | ${cells.join(" | ")} | ${share(agree, judged.length)} |`);
      }
    }
  }
}

// ─── Grading by hand ───────────────────────────────────────────────

const COLUMNS = ["id", "passage", "question", "options", "correct", "several_sentences_yn", "inference_yn"];
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
/** Every classified question, in an order that reveals neither the variant nor the difficulty. */
const graded = () =>
  rows
    .filter((r) => r.scorer === "difficulty_match")
    .flatMap((r) =>
      (r.output.questions ?? []).map((question, n) => ({
        id: hash(`${r.evalId}-${n}`).slice(0, 10),
        passage: r.input.passage ?? "",
        question,
        label: r.items[n]?.label ?? "",
      })),
    )
    .sort((a, b) => a.id.localeCompare(b.id));

function writeSheet() {
  if (existsSync(SHEET)) throw new Error(`${SHEET} exists. Move it away first, so filled answers are not lost.`);
  const clean = (text: string) => text.replace(/[\t\r\n"]+/g, " ");
  const lines = graded().slice(0, SHEET_SIZE).map(({ id, passage, question: q }) => {
    const options = [...q.options].sort();
    return [id, passage, q.text, options.join(" / "), q.options[q.correctIndex] ?? "", "", ""].map(clean).join("\t");
  });
  mkdirSync(path("./human/"), { recursive: true });
  writeFileSync(SHEET, [COLUMNS.join("\t"), ...lines, ""].join("\n"));
  console.log(`${lines.length} questions in ${SHEET}`);
}

function compareWithHuman() {
  const machine = new Map(graded().map((g) => [g.id, g]));
  const tally = { several_sentences: [0, 0], inference: [0, 0] };
  const add = (key: keyof typeof tally, answer: string | undefined, expected: string) => {
    if (!answer) return;
    tally[key][1]! += 1;
    if (answer === expected) tally[key][0]! += 1;
  };
  for (const line of readFileSync(SHEET, "utf8").split(/\r?\n/).slice(1)) {
    const cells = line.split("\t").map((cell) => cell.replace(/^"|"$/g, "").trim().toLowerCase());
    const entry = machine.get(cells[0] ?? "");
    if (!entry) continue;
    add("several_sentences", cells[5], entry.label.startsWith("SEVERAL") ? "y" : "n");
    add("inference", cells[6], entry.label.endsWith("INFERENCE") ? "y" : "n");
  }
  for (const [name, [same, all]] of Object.entries(tally)) console.log(`${name}: ${share(same!, all!)} agree with the grader`);
}

if (args.sheet) writeSheet();
else if (args.human) compareWithHuman();
else report();
