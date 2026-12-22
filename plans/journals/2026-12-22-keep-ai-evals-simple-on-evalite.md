---
title: Keep AI evals simple on Evalite
date: 2026-12-22
summary: "Keep the archived Evalite pinned, fix the judge, and add small case sets for every AI feature."
---

# Keep AI evals simple on Evalite

## What happened
Evalite was deprecated and archived on 2026-11-09. Saved runs showed two larger problems: two judge
models disagreed on 9 of 40 verdicts for identical passages, and every full run reused one cached
sample per case.

## Decision
Keep Evalite pinned instead of writing a runner, because it already covers comparison, history and
debugging. Keep cases, checks and judges free of Evalite imports so they can move to Vitest later.
Skip Langfuse, production scoring, a CI gate and a labelled judge set.

## Next steps
Follow `plans/261222-1039-simple-ai-evals/plan.md`, starting with the passage judge's faithful rule.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
