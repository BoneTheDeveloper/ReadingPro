// Holds the one eval run that may be active at a time and streams its events
// to any number of listeners. Late listeners get every earlier event first, so
// a reloaded page still sees the whole run.

export type RunEvent =
  | { type: "case-start"; caseId: string }
  | { type: "case-result"; result: unknown }
  | { type: "run-saved"; file: string; run: unknown }
  | { type: "error"; message: string };

type Listener = (event: RunEvent) => void;

type ActiveRun = { id: string; events: RunEvent[]; listeners: Set<Listener>; done: boolean };

export type RunTask<Case, Result> = {
  cases: Case[];
  caseId: (testCase: Case) => string;
  runCase: (testCase: Case) => Promise<Result>;
  save: (results: Result[]) => { file: string; run: unknown };
  concurrency: number;
};

export class RunManager {
  private runs = new Map<string, ActiveRun>();
  private activeId: string | null = null;

  get busy(): boolean {
    return this.activeId !== null;
  }

  /** Starts a run in the background; returns null while another run is active. */
  start<Case, Result>(task: RunTask<Case, Result>): string | null {
    if (this.activeId) return null;
    const id = crypto.randomUUID();
    const run: ActiveRun = { id, events: [], listeners: new Set(), done: false };
    this.runs.set(id, run);
    this.activeId = id;
    void this.execute(run, task);
    return id;
  }

  /** Replays past events, then streams new ones. Returns an unsubscribe function, or null for an unknown run. */
  subscribe(id: string, listener: Listener, onDone: () => void): (() => void) | null {
    const run = this.runs.get(id);
    if (!run) return null;
    for (const event of run.events) listener(event);
    if (run.done) {
      onDone();
      return () => {};
    }
    const wrapped: Listener = (event) => {
      listener(event);
      if (event.type === "run-saved" || event.type === "error") onDone();
    };
    run.listeners.add(wrapped);
    return () => run.listeners.delete(wrapped);
  }

  private emit(run: ActiveRun, event: RunEvent) {
    run.events.push(event);
    for (const listener of run.listeners) listener(event);
  }

  private async execute<Case, Result>(run: ActiveRun, task: RunTask<Case, Result>) {
    try {
      const results: Result[] = [];
      const queue = [...task.cases];
      const worker = async () => {
        for (let testCase = queue.shift(); testCase; testCase = queue.shift()) {
          this.emit(run, { type: "case-start", caseId: task.caseId(testCase) });
          const result = await task.runCase(testCase);
          results.push(result);
          this.emit(run, { type: "case-result", result });
        }
      };
      await Promise.all(Array.from({ length: Math.min(task.concurrency, task.cases.length) }, worker));
      const { file, run: saved } = task.save(results);
      this.emit(run, { type: "run-saved", file, run: saved });
    } catch (error) {
      this.emit(run, { type: "error", message: error instanceof Error ? error.message : String(error) });
    } finally {
      run.done = true;
      run.listeners.clear();
      this.activeId = null;
    }
  }
}
