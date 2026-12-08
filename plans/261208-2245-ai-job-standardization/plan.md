# AI job standardization, call tracking and passage evals

Status: implemented locally, not deployed · Branch: `bone/feat/ai-job-standardization`

## Outcome

- Workflow step bundles load on Vercel (passage, artifact and quiz generation work in production).
- Passage, artifact and quiz generation share one job lifecycle: a recorded failure reason, one quota
  refund on a system failure, no row stuck in `PENDING`.
- Every model call records model, latency, tokens and outcome for error, usage and timeout tracking.
  No user content is stored (see the eval data split decision).
- `pnpm eval` scores passage generation against the hand-written cases in `evals/passage/cases/`.

## Non-goals

- New UI. Entity APIs keep their response shapes; showing failure reasons and a retry button is a
  follow-up.
- Retry endpoints for passage and artifact. Quiz keeps its existing retry.
- Online scoring of production output, admin dashboard, external tracing services.
- Evals for artifact and quiz (same harness, later).

## Phases

1. **Route boundary and bundle check.** Module `index.ts` files export only the domain API; `app.ts`
   imports route files directly (ESLint override for that one file). Add
   `pnpm check:workflow-bundle`, which builds with the Vercel preset and loads `step.func` and
   `flow.func`. Evidence: `plans/reports/debug-261208-2220-workflow-step-bundle-crash.md`.
2. **AI job lifecycle.** Migration `V11__ai_jobs_and_calls.sql` adds `AiJob` and `AiCall`. New module
   `ai-job`: start a job (fails it and refunds when the workflow cannot start), mark running, completed
   or failed with an error code, refund once for system errors, fail jobs older than 30 minutes when a
   list is read. Passage, artifact and quiz services and workflows use it.
3. **Call tracking.** One wrapper around model calls records an `AiCall` row when a job id is present;
   a failed insert never fails the generation.
4. **Passage evals.** Split passage generation into a pure generate function and the store step. Case
   schema and loader (file name must equal `id`), deterministic scorers, LLM judge, a separate Vitest
   config and `pnpm eval`. Results go to `evals/results/` (git-ignored).

## Decisions taken

- Quota is refunded once for system failures in all three kinds, as quiz already does. Failures caused
  by the source (for example a video without a transcript) are not refunded.
- A job is stale after 30 minutes in `PENDING` or `RUNNING`, longer than a step's AI timeout with its
  retries.
- Eval cases are hand-written; production data feeds only operational tracking.

## Acceptance

- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass.
- `pnpm check:workflow-bundle` loads both bundles.
- Migration applies on the local database; tests cover refund-once, stale sweep and start failure.
- `pnpm eval` runs every passage case and writes a result file.

## Result (2026-12-08)

- All four phases done. Lint, typecheck, 272/272 tests and `pnpm check:workflow-bundle` pass.
  The bundle check fails on `main` with `ZodLiteral is not a constructor`.
- V11 is applied locally only. Neon and the Vercel redeploy wait for approval.
- First calibrated eval run: 3/10 passage cases pass with judge `anthropic/claude-sonnet-5.5`. The
  judge was switched from gpt-4o-mini, which marked numbers present in the source as invented.
  Remaining failures are model behaviour:
  - adds unsupported linking claims (5 cases)
  - keeps YouTube channel talk
  - writes below the target level for B1 and B2
  - stays above the target level for A2 simplification
