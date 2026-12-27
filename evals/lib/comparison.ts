// The table that compares a suite's variants: passes per case and criterion,
// one column per variant. The first variant is the baseline.

type Tally = { passed: number; total: number };

const rate = ({ passed, total }: Tally) => (total ? passed / total : 0);
const show = ({ passed, total }: Tally) => `${passed}/${total}`;

/** An unchanged prompt also moves by one sample in three, so only larger changes are marked. */
const NOTABLE_CHANGE = 0.5;

export function createComparison(suite: string, variants: string[]) {
  const rows = new Map<string, Tally[]>();

  return {
    add(caseId: string, criterion: string, variant: string, pass: boolean) {
      const key = `${caseId}  ${criterion}`;
      const row = rows.get(key) ?? variants.map(() => ({ passed: 0, total: 0 }));
      const cell = row[variants.indexOf(variant)]!;
      cell.total += 1;
      if (pass) cell.passed += 1;
      rows.set(key, row);
    },

    table(): string {
      const line = (label: string, cells: Tally[], marks = "") =>
        `${label.padEnd(62)} ${cells.map((cell) => show(cell).padEnd(7)).join(" ")} ${marks}`.trimEnd();
      const marksOf = (row: Tally[]) =>
        row
          .map((cell, i) => ({ i, change: rate(cell) - rate(row[0]!) }))
          .filter(({ i, change }) => row[0]!.total && row[i]!.total && Math.abs(change) > NOTABLE_CHANGE)
          .map(({ i, change }) => `[${i}] ${change > 0 ? "better" : "WORSE"}`)
          .join(", ");
      const totals = variants.map((_, i) => ({
        passed: [...rows.values()].reduce((sum, row) => sum + row[i]!.passed, 0),
        total: [...rows.values()].reduce((sum, row) => sum + row[i]!.total, 0),
      }));
      return [
        `\n${suite}: passes per variant (rows where all pass are hidden)`,
        ...variants.map((name, i) => `  [${i}] ${name}`),
        ...[...rows]
          .sort(([a], [b]) => a.localeCompare(b))
          .filter(([, row]) => row.some((cell) => cell.total && rate(cell) < 1))
          .map(([key, row]) => line(key, row, marksOf(row))),
        line("total", totals),
        "",
      ].join("\n");
    },
  };
}
