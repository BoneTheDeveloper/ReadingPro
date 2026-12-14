// One case of one run at a time. With compare on, a switcher toggles between
// the two compared runs. Two tabs keep each view within the screen.
import { useState } from "react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { caseTables, criteriaOf, factsOf, formatTime, longFields, resultOf, resultTexts, type EvalCase, type EvalResult, type EvalRun } from "./eval-data";
import { KeyValueTable, Status, statusText, Td, Th } from "./table";

type Tab = "result" | "output";

export function CaseDialog({
  caseId,
  testCase,
  runs,
  onClose,
}: {
  caseId: string | null;
  testCase: EvalCase | undefined;
  /** The main run, then the compared run if any. */
  runs: EvalRun[];
  onClose: () => void;
}) {
  const available = caseId ? runs.filter((run) => resultOf(run, caseId)) : [];
  const [current, setCurrent] = useState(0);
  const [tab, setTab] = useState<Tab>("result");
  const run = available[Math.min(current, available.length - 1)];
  const result = caseId && run ? resultOf(run, caseId) : null;

  return (
    <Dialog open={caseId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex rounded-[14px] h-[calc(100dvh-2rem)] flex-col gap-4 sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle className="pr-10 break-words">{caseId}</DialogTitle>
        </DialogHeader>

        {available.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Select run">
            {available.map((r, index) => (
              <Button
                key={r.file}
                size="sm"
                variant={index === current ? "default" : "outline"}
                aria-pressed={index === current}
                onClick={() => setCurrent(index)}
              >
                {formatTime(r.ranAt)} · {statusText(resultOf(r, caseId!))}
              </Button>
            ))}
          </div>
        )}

        <div className="flex gap-2 border-b border-border pb-3" role="tablist">
          {(
            [
              ["result", "Result"],
              ["output", "Output and case"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={tab === key ? "default" : "outline"}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto" role="tabpanel">
          {!result ? (
            <p className="text-muted-foreground">No run contains this case.</p>
          ) : tab === "result" ? (
            <ResultTab result={result} />
          ) : (
            <OutputTab result={result} testCase={testCase} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ResultTab({ result }: { result: EvalResult }) {
  const criteria = criteriaOf(result).sort((a, b) => Number(a.pass) - Number(b.pass));
  return (
    <div className="space-y-4">
      {result.error && <p className="break-words text-amber-text">{result.error}</p>}
      {criteria.length > 0 && (
        <div className="overflow-hidden rounded-[12px] border border-border bg-surface">
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="border-b border-border">
                <Th className="w-1/4">Criterion</Th>
                <Th className="w-20">Result</Th>
                <Th>Reason</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {criteria.map((c) => (
                <tr key={c.name}>
                  <Td className="break-words">{c.name}</Td>
                  <Td>
                    <Status result={{ pass: c.pass }} />
                  </Td>
                  <Td className="break-words text-muted-foreground">{c.detail}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <KeyValueTable rows={factsOf(result)} />
    </div>
  );
}

function TextBlock({ title, text }: { title: string; text: string }) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="rounded-[10px] border border-border bg-muted/40 p-3 text-sm leading-relaxed break-words whitespace-pre-wrap">{text}</div>
    </div>
  );
}

function OutputTab({ result, testCase }: { result: EvalResult; testCase: EvalCase | undefined }) {
  const tables = caseTables(testCase);
  return (
    <div className="space-y-6">
      <div className="grid items-start gap-4 md:grid-cols-2">
        {longFields(testCase).map(([key, text]) => (
          <TextBlock key={key} title={key} text={text} />
        ))}
        <TextBlock title="Output" text={result.output ?? "(no output)"} />
      </div>
      {resultTexts(result).map(([key, text]) => (
        <TextBlock key={key} title={key} text={text} />
      ))}
      {testCase ? (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tables.map(([group, rows]) => (
            <div key={group} className="min-w-0 space-y-2">
              <h3 className="text-sm font-semibold">{group}</h3>
              <KeyValueTable rows={rows} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground">Case file no longer exists.</p>
      )}
    </div>
  );
}
