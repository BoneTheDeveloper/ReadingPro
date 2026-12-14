# Phase 1: Shared case runner and generation overrides

## Requirements

- One function runs a single passage case (generate, checks, judge) and returns `CaseResult`.
  Both the vitest eval and the UI server use it, so scoring cannot drift.
- One function saves a run to `evals/results/passage-<stamp>.json` and rebuilds `index.html`.
- `generatePassageContent` accepts optional overrides for the passage model and the passage
  instructions. Without overrides the app behaviour and the tracked `model` stay identical.

## Files

- New `evals/lib/passage-runner.ts`: `CaseResult` type, `runPassageCase(testCase, overrides?)`,
  `saveRun(results, overrides?)` (moved from `afterAll`), `defaultPassageInstructions(options)`.
- Edit `evals/passage/passage.eval.ts`: call `runPassageCase` and `saveRun`; keep the soft
  expectations and `EVAL_CASE` filter.
- Edit `src/server/modules/passage/ingestion/generate.ts`: export `buildPassageInstructions`;
  `generatePassageContent` takes optional `overrides?: { model?: string; instructions?: string }`
  used only by the passage call (metadata call unchanged).
- Saved run JSON gains an optional `overrides` field (`{ model?, instructionsEdited: boolean,
  instructions? }`); `models.passage` records the model actually used.

## Steps

1. Add overrides to `generate.ts`, keeping defaults; `trackAiCall` gets the real model id.
2. Create `passage-runner.ts` from the body of the vitest `it` and `afterAll`.
3. Rewrite `passage.eval.ts` to use it.

## Validation

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (passage tests unchanged).
- `EVAL_CASE=en-short-no-padding pnpm eval` writes a JSON with the same shape as before.

## Rollback

Revert the three files; result JSONs stay readable since the new field is optional.
