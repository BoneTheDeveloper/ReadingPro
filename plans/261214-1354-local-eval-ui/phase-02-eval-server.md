# Phase 2: Local eval server with SSE

## Requirements

- `pnpm eval:ui` loads `.env.local`/`.env`, starts an HTTP server on `127.0.0.1:4317`
  (fixed port; on "address in use" print the owner hint and exit instead of picking another port),
  and prints the URL.
- `passage-runner.ts` and app source are loaded through a Vite dev server in middleware mode
  (`ssrLoadModule` or the module runner), reusing the `@/` alias from `vitest.eval.config.ts`.
  Check this path works before anything else; if it does not, fall back to spawning
  `vitest run` with `EVAL_CASE` and override env vars and parse its output.
- Endpoints (Hono is already a dependency):
  - `GET /` the UI page; `GET /api/data` cases, runs, default models and the default instructions
    per case options.
  - `POST /api/runs` body `{ caseIds: string[], model?, instructions? }` starts a run and returns
    `{ runId }`. One run at a time; a second request while running gets 409.
  - `GET /api/runs/:runId/events` SSE: `case-start`, `case-result` (full `CaseResult`),
    `run-saved` (file name), `error`.
- Cases run with concurrency 4, like `vitest.eval.config.ts`.

## Files

- New `evals/ui/server.ts`, new `evals/ui/run-manager.ts` (run state, SSE fan-out).
- Edit `package.json`: `"eval:ui": "node evals/ui/server.ts"`.
- `evals/results/` stays git-ignored as today (check `.gitignore`).

## Validation

- Start the server, `curl /api/data`, start a one-case run with `curl`, read the SSE stream with
  `curl -N`, confirm a new JSON file. Stop the server afterwards.

## Risk

A long run keeps going if the browser closes; that is fine (results still save). Model calls cost
money, so there is no auto-run on page load.
