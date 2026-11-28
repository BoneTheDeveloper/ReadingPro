---
phase: 4
title: "Phase 4: Docs and verify"
status: completed
priority: P2
effort: "2h"
dependencies: [3]
---

# Phase 4: Docs and verify

## Files

- Modify `docs/Requirements/epic-04-vocabulary-capture.md` (AI generator rules, preview, quota)

## Steps

1. Describe the generator: source, grouping, examples only for words without one, preview before save, and one quota unit per preview.
2. Run `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm exec knip`.
3. Check each acceptance criterion in `plan.md` and record what you observed.
