---
phase: 1
title: "Passage judge rule, cost and repeats"
status: completed
priority: P1
effort: ""
dependencies: []
---

# Phase 1: Passage judge rule, cost and repeats

## Goal

Make the existing passage eval give verdicts the user agrees with, and show real cost and time.

## Context

- With the default judge, `faithful` fails 7 of 10 cases, partly for harmless explanations such as
  "because animals eat plants or eat other animals" in an A2 passage.
- Cost tracking is written but uncommitted, and no saved run contains cost data yet.

## Files

- Modify: `evals/lib/judge.ts`, `evals/passage/passage.eval.ts`, `evalite.config.ts`
- Finish: `evals/lib/usage.ts`, `src/server/modules/passage/ingestion/generate.ts` (uncommitted work)

## Steps

1. Put the rule in the judge instructions and the `faithful` description: explaining a word or idea is
   fine; any new claim about people, events or numbers fails. Keep the other three criteria.
2. Finish cost tracking in `evals/lib/usage.ts` and the `columns` block:
   - Read the cost of cached answers too. Evalite's cache keeps the gateway's original cost, so a cached
     case can show what it would cost, marked as cached. Confirm that the wrapped model returns it.
   - Show "unknown" instead of $0 when the gateway returns no cost; `sumUsage` counts it as zero today.
   - Print one summary line per variant in the terminal: average task cost and time per case, total judge
     cost, and the number of cached calls. Leave cached calls out of the average time.
   - Fix the indentation.
3. Read `trialCount` from `EVAL_TRIALS`, default 1.
4. Rerun the 10 cases. Passages come from the cache, so only the judge changes.
5. Give the user a table of old and new verdicts with reasons. Adjust the rule where they disagree.
6. Run one case with `--noCache` and confirm that task and judge cost are recorded.

## Verification

- `pnpm typecheck`, `pnpm lint`, and the passage module's tests pass.
- A cached rerun shows the same task cost as the run that made the answers, marked as cached.
- The terminal prints one summary line per variant.
- The uncached case shows a non-zero cost, or "unknown", for both task and judge.
- `EVAL_TRIALS=3` on one case produces three separate passages.
