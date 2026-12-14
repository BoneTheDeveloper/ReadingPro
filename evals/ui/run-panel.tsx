// Starts a run: pick cases, optionally another passage model or edited
// instructions. Edited instructions replace every selected case's own prompt.
import { useState } from "react";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Textarea } from "@/client/components/ui/textarea";
import type { EvalCase, EvalData } from "./eval-data";

export type RunRequest = { caseIds: string[]; model?: string; instructions?: string };

export function RunPanel({
  cases,
  defaults,
  running,
  progress,
  onRun,
}: {
  cases: EvalCase[];
  defaults: EvalData["defaults"];
  running: boolean;
  progress: string | null;
  onRun: (request: RunRequest) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [model, setModel] = useState("");
  const [instructions, setInstructions] = useState<string | null>(null);

  const firstSelected = cases.find((c) => selected.has(c.id))?.id;
  const defaultInstructions = firstSelected ? defaults.instructions[firstSelected] ?? "" : "";
  const shownInstructions = instructions ?? defaultInstructions;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className="space-y-4 rounded-[12px] border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Run cases</h2>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setSelected(new Set(cases.map((c) => c.id)))}>
            Select all
          </Button>
          <Button size="sm" variant="outline" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {cases.map((c) => (
          <label
            key={c.id}
            className="flex cursor-pointer items-center gap-2 rounded-[11px] border border-border px-3 py-1.5 text-sm has-checked:border-primary has-checked:text-primary"
          >
            <input type="checkbox" className="accent-primary" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
            {c.id}
          </label>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,20rem)_1fr]">
        <div className="space-y-2">
          <Label htmlFor="eval-model">Passage model</Label>
          <Input id="eval-model" value={model} placeholder={defaults.passageModel} onChange={(e) => setModel(e.target.value)} />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="eval-instructions">Instructions</Label>
            {instructions !== null && (
              <Button size="xs" variant="ghost" onClick={() => setInstructions(null)}>
                Reset
              </Button>
            )}
          </div>
          <Textarea
            id="eval-instructions"
            className="max-h-72 rounded-[11px] font-mono text-xs"
            value={shownInstructions}
            disabled={!firstSelected}
            onChange={(e) => setInstructions(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {firstSelected
              ? `Shows the prompt of ${firstSelected}. An edited prompt replaces the prompt of every selected case.`
              : "Select a case to see its prompt."}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button
          disabled={running || selected.size === 0}
          onClick={() =>
            onRun({
              caseIds: [...selected],
              model: model.trim() || undefined,
              instructions: instructions !== null && instructions !== defaultInstructions ? instructions : undefined,
            })
          }
        >
          {running ? "Running…" : selected.size ? `Run ${selected.size} case${selected.size === 1 ? "" : "s"}` : "Run"}
        </Button>
        {progress && <span className="text-sm text-muted-foreground tabular-nums">{progress}</span>}
      </div>
    </section>
  );
}
