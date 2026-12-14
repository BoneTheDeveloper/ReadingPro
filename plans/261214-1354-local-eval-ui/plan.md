# Local eval UI

Status: superseded 2026-12-14 by Evalite (`pnpm eval:ui`); the custom server and page were removed · Branch: `bone/feat/ai-observability`

## Outcome

`pnpm eval:ui` starts a local-only server and opens a page where you can pick passage cases, edit
the passage prompt or switch the passage model, run one case or the whole suite, watch results arrive
case by case (SSE), and compare the new run with earlier runs in `evals/results/`.

## Constraints

- Local only: binds to `127.0.0.1`, not part of the Nitro app, the Vite client or any deploy.
- Hand-written cases in `evals/passage/cases/` only. No user data.
- Model calls still go through the Vercel AI Gateway (same `AI_GATEWAY_API_KEY`).
- Runs from the UI are saved in the same `passage-*.json` format. The static `pnpm eval:report` page
  is removed (decision 2026-12-14); `pnpm eval:ui` is the only UI and uses the app's components. A run that used an edited prompt or another model records that override.

## Non-goals

- Online evals on production traffic, Langfuse or other new infrastructure.
- Storing eval results in the production database.
- Editing case files or the judge from the UI; saving an edited prompt back into `generate.ts`.
- Evals for artifact and quiz.

## Phases

1. [Shared case runner and generation overrides](phase-01-shared-runner.md)
2. [Local eval server with SSE](phase-02-eval-server.md)
3. [Interactive UI in React with the app's components](phase-03-interactive-ui.md)

## Acceptance criteria

- `pnpm eval:ui` prints a URL; opening it lists cases and past runs.
- Running one case and the full suite from the UI streams each case result as it finishes and
  saves a new run that appears in the run list and can be compared with an older run.
- A run with an edited prompt or model shows that override in the run list and the saved JSON.
- `pnpm eval`, `pnpm test`, lint and typecheck pass; passage generation in the
  app behaves exactly as before.

## Key risk

The eval logic lives inside a vitest file and source imports use the `@/` alias, which plain
`node` cannot resolve. Phase 1 moves the per-case logic into a plain module; phase 2 loads it through
Vite's server-side module loading (Vite 8 is already a dependency) so the alias works without a new
tool. Verify that loading path first in phase 2 before building the UI on it.
