// The eval page has two tabs. Results: one saved run (optionally compared with
// another), its setup (models, instructions), metrics, pass rate per criterion
// with the failing cases, and cases grouped by job kind and source. Live run:
// pick cases, a model and instructions, start a run and watch results arrive.
import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import { CaseDialog } from "./case-dialog";
import {
  criteriaOf,
  criteriaRates,
  formatSeconds,
  groupOf,
  metricsOf,
  percent,
  resultOf,
  runLabel,
  setupOf,
  type EvalCase,
  type EvalData,
  type EvalResult,
  type EvalRun,
} from "./eval-data";
import { RunPanel, type RunRequest } from "./run-panel";
import { Panel, Status, Td, Th } from "./table";

const LIVE = "live";

type Tab = "results" | "live";
type Live = { run: EvalRun; total: number; savedFile: string | null; error: string | null };
type OpenCase = { id: string; runs: EvalRun[] };

export function EvalApp() {
  const query = useQuery({
    queryKey: ["eval-data"],
    queryFn: async () => {
      const response = await fetch("/api/data");
      if (!response.ok) throw new Error(`Could not load eval data (${response.status}).`);
      return (await response.json()) as EvalData;
    },
  });
  const data = query.data;
  const [tab, setTab] = useState<Tab>("results");
  const [mainFile, setMainFile] = useState<string | null>(null);
  const [compareFile, setCompareFile] = useState<string | null>(null);
  const [openCase, setOpenCase] = useState<OpenCase | null>(null);
  const [live, setLive] = useState<Live | null>(null);

  const runs = data?.runs ?? [];
  const main = runs.find((r) => r.file === mainFile) ?? runs[0] ?? null;
  const compare = compareFile ? (runs.find((r) => r.file === compareFile && r.file !== main?.file) ?? null) : null;
  const cases = useMemo(() => new Map((data?.cases ?? []).map((c) => [c.id, c])), [data]);

  const startRun = async (request: RunRequest) => {
    const response = await fetch("/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    const body = (await response.json()) as { runId?: string; error?: string };
    const fresh = { run: emptyLiveRun(request), total: request.caseIds.length, savedFile: null };
    if (!body.runId) {
      setLive({ ...fresh, error: body.error ?? "Could not start the run." });
      return;
    }
    setLive({ ...fresh, error: null });
    const events = new EventSource(`/api/runs/${body.runId}/events`);
    events.addEventListener("case-result", (message) => {
      const { result } = JSON.parse((message as MessageEvent<string>).data) as { result: EvalResult };
      setLive((prev) => prev && { ...prev, run: withResult(prev.run, result) });
    });
    events.addEventListener("run-saved", (message) => {
      const { file } = JSON.parse((message as MessageEvent<string>).data) as { file: string };
      events.close();
      setLive((prev) => prev && { ...prev, savedFile: file });
      void query.refetch();
    });
    events.addEventListener("error", (message) => {
      const data = (message as MessageEvent<string>).data;
      events.close();
      setLive((prev) => prev && { ...prev, error: data ? (JSON.parse(data) as { message: string }).message : "Lost the connection to the eval server." });
    });
  };

  if (query.error) return <Shell><p className="text-destructive">{query.error.message}</p></Shell>;
  if (!data) return <Shell><p className="text-muted-foreground">Loading…</p></Shell>;

  const running = Boolean(live && !live.savedFile && !live.error);
  const progress = live
    ? live.error
      ? live.error
      : live.savedFile
        ? `Saved ${live.savedFile}`
        : `${live.run.results.length}/${live.total} cases done`
    : null;

  return (
    <Shell>
      <div className="flex gap-2 border-b border-border pb-3" role="tablist">
        {(
          [
            ["results", "Results"],
            ["live", running ? `Live run (${live!.run.results.length}/${live!.total})` : "Live run"],
          ] as const
        ).map(([key, label]) => (
          <Button key={key} size="sm" role="tab" aria-selected={tab === key} variant={tab === key ? "default" : "outline"} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </div>

      {tab === "live" ? (
        <div className="space-y-8" role="tabpanel">
          <RunPanel cases={data.cases} defaults={data.defaults} running={running} progress={progress} onRun={(r) => void startRun(r)} />
          {live && live.run.results.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold">{runLabel(live.run)}</h2>
                {live.savedFile && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setMainFile(live.savedFile);
                      setCompareFile(null);
                      setTab("results");
                    }}
                  >
                    Open in results
                  </Button>
                )}
              </div>
              <Kpis main={live.run} compare={null} />
              <CasesTable main={live.run} compare={null} cases={cases} onOpenCase={(id) => setOpenCase({ id, runs: [live.run] })} />
            </>
          )}
        </div>
      ) : !main ? (
        <p className="text-muted-foreground" role="tabpanel">
          No runs yet. Start one in the Live run tab or run pnpm eval.
        </p>
      ) : (
        <div className="space-y-8" role="tabpanel">
          <div className="flex flex-wrap items-end gap-3">
            <RunSelect id="main-run" label="Run" runs={runs} value={main.file} onChange={setMainFile} />
            {runs.length > 1 && (
              <Button variant="outline" onClick={() => setCompareFile(compare ? null : (runs.find((r) => r.file !== main.file)?.file ?? null))}>
                {compare ? "Stop comparing" : "Compare"}
              </Button>
            )}
            {compare && (
              <RunSelect
                id="compare-run"
                label="Compare with"
                runs={runs.filter((r) => r.file !== main.file)}
                value={compare.file}
                onChange={setCompareFile}
              />
            )}
          </div>

          <SetupTable main={main} compare={compare} />
          <Kpis main={main} compare={compare} />
          <CriteriaTable main={main} compare={compare} onOpenCase={(id) => setOpenCase({ id, runs: [main, compare].filter((r): r is EvalRun => r !== null) })} />
          <CasesTable
            main={main}
            compare={compare}
            cases={cases}
            onOpenCase={(id) => setOpenCase({ id, runs: [main, compare].filter((r): r is EvalRun => r !== null) })}
          />
        </div>
      )}

      <CaseDialog
        key={openCase?.id ?? "closed"}
        caseId={openCase?.id ?? null}
        testCase={openCase ? cases.get(openCase.id) : undefined}
        runs={openCase?.runs ?? []}
        onClose={() => setOpenCase(null)}
      />
    </Shell>
  );
}

/** Models and instructions of the run (and the compared run): the inputs behind every number below. */
function SetupTable({ main, compare }: { main: EvalRun; compare: EvalRun | null }) {
  const a = new Map(setupOf(main));
  const b = new Map(compare ? setupOf(compare) : []);
  const keys = [...new Set([...a.keys(), ...b.keys()])];
  return (
    <Panel title="Setup">
      <table className="w-full table-fixed text-sm">
        <thead>
          <tr className="border-b border-border">
            <Th className="w-1/4" />
            <Th>Run</Th>
            {compare && <Th>Compared</Th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {keys.map((key) => {
            const differs = compare && a.get(key) !== b.get(key);
            return (
              <tr key={key}>
                <Td className="text-muted-foreground">{key}</Td>
                <Td className={cn("break-words", differs && "font-semibold")}>{a.get(key) ?? "–"}</Td>
                {compare && <Td className={cn("break-words", differs && "font-semibold")}>{b.get(key) ?? "–"}</Td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}

function emptyLiveRun(request: RunRequest): EvalRun {
  return {
    file: LIVE,
    suite: "passage",
    ranAt: new Date().toISOString(),
    overrides: { model: request.model, instructions: request.instructions },
    summary: { cases: 0, passed: 0 },
    results: [],
  };
}

function withResult(run: EvalRun, result: EvalResult): EvalRun {
  const results = [...run.results.filter((r) => r.id !== result.id), result];
  return { ...run, results, summary: { cases: results.length, passed: results.filter((r) => r.pass).length } };
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Passage evals</h1>
        {children}
      </main>
    </div>
  );
}

function RunSelect({ id, label, runs, value, onChange }: { id: string; label: string; runs: EvalRun[]; value: string; onChange: (file: string) => void }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 max-w-full rounded-[11px] border border-input bg-surface px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/10"
      >
        {runs.map((run) => (
          <option key={run.file} value={run.file}>
            {runLabel(run)}
          </option>
        ))}
      </select>
    </div>
  );
}

function Kpis({ main, compare }: { main: EvalRun; compare: EvalRun | null }) {
  const a = metricsOf(main);
  const b = compare ? metricsOf(compare) : null;
  const tiles: { label: string; value: number | null; prev: number | null | undefined; unit: string; lowerIsBetter: boolean }[] = [
    { label: `Pass rate (${a.passCount})`, value: a.passRate, prev: b?.passRate, unit: "%", lowerIsBetter: false },
    { label: "Run errors", value: a.errors, prev: b?.errors, unit: "", lowerIsBetter: true },
    { label: "Latency p50", value: a.p50, prev: b?.p50, unit: " s", lowerIsBetter: true },
    { label: "Latency p95", value: a.p95, prev: b?.p95, unit: " s", lowerIsBetter: true },
  ];
  const round = (n: number) => Math.round(n * 10) / 10;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => {
        const delta = tile.value != null && tile.prev != null ? round(tile.value - tile.prev) : null;
        const better = delta != null && (tile.lowerIsBetter ? delta < 0 : delta > 0);
        return (
          <div key={tile.label} className="rounded-[12px] border border-border bg-surface p-4">
            <p className="text-sm text-muted-foreground">{tile.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{tile.value == null ? "–" : `${round(tile.value)}${tile.unit}`}</p>
            {delta != null && (
              <p className={cn("mt-1 text-xs tabular-nums", delta === 0 ? "text-muted-foreground" : better ? "text-success" : "text-destructive")}>
                {delta > 0 ? "+" : ""}
                {delta}
                {tile.unit}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function CriteriaTable({ main, compare, onOpenCase }: { main: EvalRun; compare: EvalRun | null; onOpenCase: (id: string) => void }) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const a = criteriaRates(main);
  const b = criteriaRates(compare);
  const names = [...new Set([...a.keys(), ...b.keys()])].sort();
  const cell = (e: { pass: number; total: number } | undefined) => (e ? `${percent(e.pass, e.total)}% (${e.pass}/${e.total})` : "–");
  const columns = compare ? 4 : 3;

  return (
    <Panel title="Pass rate by criterion">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <Th>Criterion</Th>
              <Th numeric>Run</Th>
              {compare && <Th numeric>Compared</Th>}
              <Th />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {names.map((name) => {
              const ea = a.get(name);
              const eb = b.get(name);
              const worse = ea && eb && (percent(ea.pass, ea.total) ?? 0) < (percent(eb.pass, eb.total) ?? 0);
              const failed = ea?.failed ?? [];
              const isOpen = expanded.has(name);
              return (
                <Fragment key={name}>
                  <tr>
                    <Td>{name}</Td>
                    <Td numeric className={cn(worse && "text-destructive")}>{cell(ea)}</Td>
                    {compare && <Td numeric className="text-muted-foreground">{cell(eb)}</Td>}
                    <Td numeric>
                      {failed.length > 0 && (
                        <Button
                          size="xs"
                          variant="ghost"
                          aria-expanded={isOpen}
                          onClick={() =>
                            setExpanded((prev) => {
                              const next = new Set(prev);
                              if (next.has(name)) next.delete(name);
                              else next.add(name);
                              return next;
                            })
                          }
                        >
                          {isOpen ? "Hide failed" : `Show failed (${failed.length})`}
                        </Button>
                      )}
                    </Td>
                  </tr>
                  {isOpen && (
                    <tr>
                      <td colSpan={columns} className="bg-muted/40 px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {failed.map((id) => (
                            <Button key={id} size="xs" variant="outline" onClick={() => onOpenCase(id)}>
                              {id}
                            </Button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function CasesTable({
  main,
  compare,
  cases,
  onOpenCase,
}: {
  main: EvalRun;
  compare: EvalRun | null;
  cases: Map<string, EvalCase>;
  onOpenCase: (id: string) => void;
}) {
  const ids = [...new Set([...main.results, ...(compare?.results ?? [])].map((r) => r.id))].sort();
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const group = groupOf(main, cases.get(id));
    groups.set(group, [...(groups.get(group) ?? []), id]);
  }
  const columns = compare ? 5 : 4;

  return (
    <Panel title="Cases">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <Th>Case</Th>
              <Th>Run</Th>
              {compare && <Th>Compared</Th>}
              <Th numeric>Failed criteria</Th>
              <Th numeric>Latency</Th>
            </tr>
          </thead>
          {[...groups].map(([group, list]) => {
            const passed = list.filter((id) => resultOf(main, id)?.pass).length;
            return (
              <tbody key={group} className="divide-y divide-border border-t border-border">
                <tr className="bg-muted/40">
                  <th scope="rowgroup" colSpan={columns} className="px-4 py-2 text-left text-xs font-semibold text-muted-foreground">
                    {group} · {passed}/{list.length} pass
                  </th>
                </tr>
                {list.map((id) => {
                  const a = resultOf(main, id);
                  const failed = criteriaOf(a).filter((c) => !c.pass).length;
                  return (
                    <tr
                      key={id}
                      tabIndex={0}
                      className="cursor-pointer hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                      onClick={() => onOpenCase(id)}
                      onKeyDown={(e) => e.key === "Enter" && onOpenCase(id)}
                    >
                      <Td>{id}</Td>
                      <Td>
                        <Status result={a} />
                      </Td>
                      {compare && (
                        <Td>
                          <Status result={resultOf(compare, id)} />
                        </Td>
                      )}
                      <Td numeric>{failed || ""}</Td>
                      <Td numeric>{a?.latencyMs ? formatSeconds(a.latencyMs) : "–"}</Td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </Panel>
  );
}
